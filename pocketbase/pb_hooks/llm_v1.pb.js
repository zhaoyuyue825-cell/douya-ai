/// <reference path="../pb_data/types.d.ts" />
// 文本模型网关：/api/douya/chat/completions、/v1/chat/completions 等
// 优先读 site_settings，再回退进程环境变量

onBootstrap(function (e) {
  e.next();
  try {
    var jobs = null;
    try {
      jobs = $app.findCollectionByNameOrId("woodpecker_llm_jobs");
    } catch (_) {
      jobs = null;
    }
    if (!jobs) {
      jobs = new Collection({
        type: "base",
        name: "woodpecker_llm_jobs",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "user", type: "text", required: true, max: 64 },
          { name: "key_id", type: "text", required: true, max: 64 },
          { name: "model", type: "text", required: true, max: 80 },
          {
            name: "status",
            type: "select",
            required: true,
            maxSelect: 1,
            values: ["running", "success", "failed"],
          },
          { name: "response", type: "json" },
          { name: "error_message", type: "text", max: 1000 },
          { name: "cost", type: "number", min: 0 },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
      });
      $app.save(jobs);
    }
  } catch (err) {
    try {
      $app.logger().error("llm v1 bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

function makeDouyaChat() {
  // 2026-11-18 新规则：无 Key 且名下有「余额不足自动退回」的通道时的提示。
  // 当前余额已高于退回时记录的余额 → 已充值，提示联系管理员重新配置；未充值 → 提示先充值。
  function __balReleaseHint(u0) {
    try {
      if (!u0) return "";
      var du0 = $app.findRecordById("douya_users", String(u0));
      if (!du0) return "";
      var un0 = String(du0.get("username") || du0.get("email") || u0);
      var rel0 = [];
      var tag0 = "｜原" + un0 + "｜";
      var cand0 = $app.findRecordsByFilter("rh_key_pool", "status='free' && remark~'余额不足自动退回'", "-updated", 50, 0) || [];
      for (var ci0 = 0; ci0 < cand0.length; ci0++) { if (String(cand0[ci0].get("remark") || "").indexOf(tag0) >= 0) { rel0 = [cand0[ci0]]; break; } }
      if (!rel0.length) return "";
      var recUp0 = "";
      var candE0 = $app.findRecordsByFilter("rh_key_pool", "status='free' && remark~'会员到期/降级自动回收'", "-updated", 50, 0) || [];
      for (var cj0 = 0; cj0 < candE0.length; cj0++) { if (String(candE0[cj0].get("remark") || "").indexOf("｜原" + un0) >= 0) { recUp0 = String(candE0[cj0].get("updated") || ""); break; } }
      if (recUp0 && recUp0 > String(rel0[0].get("updated") || "")) return "";
      var bal0 = 0;
      try {
        var __wb0 = $app.findFirstRecordByData("pocket_wallet_users", "user", String(u0));
        bal0 = Number(__wb0.get("balance")) || 0;
      } catch (_) {
        bal0 = Number(du0.get("balance") || 0);
      }
      var mm0 = String(rel0[0].get("remark") || "").match(/余额([0-9.]+)/);
      var relBal0 = mm0 ? Number(mm0[1]) : -1;
      if (relBal0 >= 0 ? bal0 > relBal0 : bal0 > 0)
        return "原APIkey因余额不足被退回，请联系管理员重新配置";
      return "豆芽余额不足，请充值后联系管理员重新配置APIKEY";
    } catch (_) {
      return "";
    }
  }
  return function (e) {
    var asJob = false;
    try {
      var pth = "";
      try {
        pth = String(e.request.url.path || e.request.url || "");
      } catch (_) {
        pth = "";
      }
      if (!pth) {
        try {
          pth = String((e.requestInfo() || {}).path || "");
        } catch (_) {}
      }
      if (pth.indexOf("/jobs") >= 0) asJob = true;
    } catch (_) {
      asJob = false;
    }
    // 语言模型按 token 计费：in/out 为上游美元/千token 单价；本站售价 = (in*输入 + out*输出)/1000 × FX × 1.5
    // base 为无 token 用量时的最低预扣/保底价（元）。FX 取 7.2（略高于上游结算汇率，留波动缓冲）。
    var FX = 7.2,
      MARKUP = 1.5;
    function cnyPer1k(usd) {
      return Math.round(usd * FX * MARKUP * 100000) / 100000;
    }
    function tokenCost(cfg, inTok, outTok, cacheReadTok) {
      var inN = Number(inTok) || 0;
      var outN = Number(outTok) || 0;
      var crN = Math.min(inN, Math.max(0, Number(cacheReadTok) || 0));
      var useLong = Number(cfg.longCtxThreshold) > 0 && inN > Number(cfg.longCtxThreshold);
      var inRate = useLong && Number(cfg.inLong) > 0 ? Number(cfg.inLong) : Number(cfg.in || 0);
      var outRate = useLong && Number(cfg.outLong) > 0 ? Number(cfg.outLong) : Number(cfg.out || 0);
      var crRate = useLong && Number(cfg.inCacheLong) > 0
        ? Number(cfg.inCacheLong)
        : (Number(cfg.inCache) > 0 ? Number(cfg.inCache) : inRate);
      var normalIn = Math.max(0, inN - crN);
      var p = (cpg(normalIn, inRate) + cpg(crN, crRate) + cpg(outN, outRate)) / 1000;
      var floor = cfg.direct === "lec" ? 0.0001 : (Number(cfg.base) || 0.01);
      return Math.max(p, floor);
    }
    function cpg(tok, cnyPer1k) {
      return (Number(tok) || 0) * Number(cnyPer1k || 0);
    }
    function modelCfg(up, base, inUsd, outUsd, extra) {
      var o = {
        upstream: up,
        base: base,
        max: 16384,
        in: cnyPer1k(inUsd),
        out: cnyPer1k(outUsd),
        inUsd: inUsd,
        outUsd: outUsd,
      };
      if (extra) for (var k in extra) o[k] = extra[k];
      return o;
    }
    var MODELS = {
      // ---- 低价快速档 ----
      "gemini-3.1-flash-lite": modelCfg(
        "google/gemini-3.1-flash-lite-preview",
        0.005,
        0.000125,
        0.00075,
        { max: 8192 },
      ),
      "doubao-seed-evolving": modelCfg(
        "bytedance/doubao-seed-evolving",
        0.01,
        0.00070833,
        0.00354167,
        { max: 8192 },
      ),
      "qwen3.6-flash": modelCfg("qwen/qwen3.6-flash", 0.005, 0.00016667, 0.001, { max: 8192 }),
      "deepseek-v4-flash": modelCfg("deepseek/deepseek-v4-flash", 0.005, 0.00009722, 0.00019445, {
        max: 8192,
      }),
      "glm-5-turbo": modelCfg("glm-5-turbo", 0.01, 0.00069444, 0.00305556, { max: 8192 }),
      "gemini-2.5-flash": modelCfg("google/gemini-2.5-flash", 0.005, 0.00015, 0.00125, {
        max: 8192,
      }),
      // ---- 中价款 ----
      "qwen3.7-max": modelCfg("qwen/qwen3.7-max", 0.015, 0.00166667, 0.005),
      "qwen3.7-plus": modelCfg("qwen/qwen3.7-plus", 0.01, 0.00027778, 0.00111111, { vision: true }),
      "gemini-3.5-flash": modelCfg("google/gemini-3.5-flash", 0.01, 0.00075, 0.0045, {
        vision: true,
      }),
      "gemini-3.6-flash": modelCfg("google/gemini-3.6-flash", 0.01, 0.00075, 0.0045, {
        vision: true,
      }),
      "deepseek-v4-pro": modelCfg("deepseek/deepseek-v4-pro", 0.005, 0.00029167, 0.00058333),
      "glm-5.2": modelCfg("glm-5.2", 0.01, 0.00072222, 0.00252778),
      "doubao-seed-2.1-pro": modelCfg(
        "bytedance/doubao-seed-2.1-pro",
        0.01,
        0.00070833,
        0.00354167,
        { vision: true },
      ),
      "minimax-m2.7": modelCfg("minimax/minimax-m2.7", 0.005, 0.0003, 0.0012, { max: 8192 }),
      // ---- MiniMax 官方直连（2026-11-24 站长接入）----
      // direct:"minimax" → 不进会员密钥池租约：上游切 MiniMax 国内官方站，Key 读站点设置 MINIMAX_API_KEY（全站共享），
      // 会员无需绑定任何上游密钥（与 apigoto 生图渠道同口径）。
      // in/out 成本口径参照官方标价（美元/千token）：M2.7 官方标价 0.0003/0.0012，M3 旗舰按双倍、M3.1-Flash 按半价预设，
      // 售价 = 成本 × FX7.2 × 1.5；站长可在定价页用固定价整体覆盖。
      "mmx-m3": modelCfg("MiniMax-M3", 0.02, 0.0006, 0.0024, { direct: "minimax" }),
      "mmx-m31-flash": modelCfg("MiniMax-M3.1-Flash", 0.01, 0.0002, 0.0006, {
        direct: "minimax",
        max: 8192,
      }),
      // ---- 1a2 文本直连（2026-11-24 站长接入，同 mmx 模式）----
      // direct:"1a2" → 不进会员密钥池租约：上游 https://1a2.cn/v1/chat/completions，
      // Key 读站点设置 NEWAPI_TEXT_KEY（独立于生图渠道密钥位，令牌需在上游授权对应文本模型分组）。
      // 售价口径（2026-11-25 修正）：上游实付 ≈ 输入 ¥0.38、输出 ¥1.51 /百万 Token，
      // 售价 = 实付 ×1.5 = 输入 ¥0.57、输出 ¥2.26 /百万 Token（inUsd/outUsd 为美元/千token），定价页可覆盖。
      // 此前按虚构「官方标价翻倍」反推为 ¥4/¥16，约为上游 10 倍，扣费虚高，已修正。
      "dsx-v41-flash": modelCfg("deepseek-v4.1-flash", 0.01, 0.00005278, 0.00020926, {
        direct: "1a2",
        max: 8192,
      }),
      // ---- lecapi 文本直连（严格按上游 api.lecapi.net 实付单价 ×1.5，精确到元/千token，含长上下文与缓存分档）----
      "gemini-4-neon": modelCfg("gemini-4-neon", 0.0001, 0, 0, {
        direct: "lec",
        max: 16384,
        in: 0.0022275,
        out: 0.0111375,
        inCache: 0.000111375,
        vision: true,
      }),
      "gemini-4-hydrogen": modelCfg("gemini-4-hydrogen", 0.0001, 0, 0, {
        direct: "lec",
        max: 16384,
        in: 0.00111375,
        out: 0.00556875,
        inCache: 0.0000556875,
        vision: true,
      }),
      "gemini-4-carbon": modelCfg("gemini-4-carbon", 0.0001, 0, 0, {
        direct: "lec",
        max: 16384,
        in: 0.00297,
        out: 0.01485,
        inCache: 0.0001485,
        vision: true,
      }),
      "deepseek-v4.1-flash-kr": modelCfg("deepseek-v4.1-flash-kr", 0.0001, 0, 0, {
        direct: "lec",
        max: 8192,
        in: 0.00012375,
        out: 0.000495,
        inCache: 0.000002475,
      }),
      "gpt-6.3-astra-kr": modelCfg("gpt-6.3-astra-kr", 0.0001, 0, 0, {
        direct: "lec",
        max: 16384,
        in: 0.000528,
        out: 0.00264,
        inCache: 0.0000264,
        longCtxThreshold: 272000,
        inLong: 0.001056,
        outLong: 0.00396,
        inCacheLong: 0.0000528,
        vision: true,
      }),
      "claude-opus-5-5": modelCfg("claude-opus-5-5", 0.0001, 0, 0, {
        direct: "lec",
        max: 16384,
        in: 0.0033,
        out: 0.0165,
        inCache: 0.000165,
        vision: true,
      }),
      "claude-fable-5": modelCfg("claude-fable-5", 0.0001, 0, 0, {
        direct: "lec",
        max: 16384,
        in: 0.018975,
        out: 0.094875,
        inCache: 0.0018975,
        vision: true,
      }),
      "gemini-4-argon": modelCfg("gemini-4-argon", 0.0001, 0, 0, {
        direct: "lec",
        max: 16384,
        in: 0.00183,
        out: 0.00999,
      }),
      "gpt-6.1-sol": modelCfg("gpt-6.1-sol", 0.0001, 0, 0, {
        direct: "lec",
        max: 16384,
        in: 0.000528,
        out: 0.00264,
        inCache: 0.0000264,
        longCtxThreshold: 272000,
        inLong: 0.001056,
        outLong: 0.00528,
        inCacheLong: 0.0000528,
      }),
      // ---- 旗舰款 ----
      "gpt-5.5": modelCfg("openai/gpt-5.5", 0.03, 0.005, 0.03),
      "gpt-5.5-pro": modelCfg("openai/gpt-5.5-pro", 0.1, 0.03, 0.18, { vision: true }),
      "claude-sonnet-5": modelCfg("anthropic/claude-sonnet-5", 0.02, 0.0016, 0.008, {
        vision: true,
      }),
      "claude-opus-5": modelCfg("anthropic/claude-opus-5", 0.03, 0.004, 0.02, { vision: true }),
      // 2026-12-22 原 anthropic/claude-fable-5 会员绑钥条目删除：同名货号由上方 direct:"lec" 直连条目承接。
      "grok-4.5": modelCfg("xai/grok-4.5", 0.02, 0.0017, 0.0051, { vision: true }),
      // ---- 别名 ----
      "qwen-max": modelCfg("qwen/qwen3.7-max", 0.015, 0.00166667, 0.005),
      qwen: modelCfg("qwen/qwen3.7-max", 0.015, 0.00166667, 0.005),
      "claude-sonnet": modelCfg("anthropic/claude-sonnet-5", 0.02, 0.0016, 0.008, { vision: true }),
      deepseek: modelCfg("deepseek/deepseek-v4-pro", 0.005, 0.00029167, 0.00058333),
      "deepseek-chat": modelCfg("deepseek/deepseek-v4-pro", 0.005, 0.00029167, 0.00058333),
      "gpt-5": modelCfg("openai/gpt-5.5", 0.03, 0.005, 0.03),
      gemini: modelCfg("google/gemini-3.5-flash", 0.01, 0.00075, 0.0045, { vision: true }),
    };

    function fp(m) {
      return String(m || "").substring(0, 80);
    }

    function shaHex(s) {
      // 必须与 console 创建密钥、api_v1 鉴权使用同一套算法
      try {
        var bytes = $security.sha256(String(s || ""));
        var hex = "";
        for (var i = 0; i < bytes.length; i++) {
          var v = bytes[i] & 0xff;
          var hh = v.toString(16);
          if (hh.length < 2) hh = "0" + hh;
          hex += hh;
        }
        return hex;
      } catch (_) {
        return String($security.sha256(String(s || "")));
      }
    }

    function readSetting(key) {
      try {
        var rec = $app.findFirstRecordByData("site_settings", "key", key);
        if (rec) {
          var v = String(rec.get("value") || "");
          if (v) return v;
        }
      } catch (_) {}
      try {
        var env = $os.getenv(key);
        if (env) return String(env);
      } catch (_) {}
      return "";
    }

    function resolveUpstreamKey(forUid) {
      // 1) 用户已绑定
      try {
        var uid0 = String(forUid || "");
        if (uid0) {
          var pool = null;
          try {
            pool =
              $app.findRecordsByFilter(
                "rh_key_pool",
                "assigned_to={:u} && status={:s}",
                "-assigned_at",
                1,
                0,
                { u: uid0, s: "assigned" },
              ) || [];
          } catch (_) {
            pool = [];
          }
          if (pool && pool.length) {
            var kv = String(pool[0].get("key_value") || "");
            if (kv) return kv;
          }
          // 2026-11-19 新规则：废除「未绑定自动领 Key」——无绑定直接返回空，由调用方明确报未绑定。
          return "";
          // 2) 未绑定：自动从空闲池领 1 个（已停用）
          var freeRecs = null;
          try {
            freeRecs =
              $app.findRecordsByFilter("rh_key_pool", "status='free'", "created", 1, 0, {}) || [];
          } catch (_) {
            freeRecs = [];
          }
          if (!freeRecs || !freeRecs.length) {
            try {
              freeRecs =
                $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 1, 0, {
                  s: "free",
                }) || [];
            } catch (_) {
              freeRecs = [];
            }
          }
          if (freeRecs && freeRecs.length) {
            var pr = freeRecs[0];
            var uname = uid0;
            try {
              var du = $app.findRecordById("douya_users", uid0);
              if (du) uname = String(du.get("username") || uid0);
            } catch (_) {}
            try {
              pr.set("status", "assigned");
              pr.set("assigned_to", uid0);
              pr.set("assigned_user", uname);
              pr.set("assigned_at", new Date().toISOString());
              $app.save(pr);
              var kv2 = String(pr.get("key_value") || "");
              if (kv2) return kv2;
            } catch (ae) {
              try {
                $app.logger().error("rh_pool_auto_assign: " + String((ae && ae.message) || ae));
              } catch (_) {}
            }
          }
        }
      } catch (e1) {
        try {
          $app.logger().error("resolveUpstreamKey pool: " + String((e1 && e1.message) || e1));
        } catch (_) {}
      }
      // 未绑定用户 Key 时拒绝调用，避免绕过会员 Key 池和并发租约。
      return "";
    }

    function resolveUpstreamUrl() {
      var u = readSetting("DOUYAAI_TEXT_UPSTREAM_URL");
      if (u) return u;
      return "https://llm.runninghub.cn/v1/chat/completions";
    }

    function authKey() {
      // 鉴权收口: 文本生成（拆剧本、美术设定）只认控制台创建的豆芽 sk- API Key。
      // 支持 Authorization: Bearer sk-xxx 与 OpenAI 系的 X-Api-Key/x-api-key 两种头。
      // 不再接受啄木鸟登录态、网页登录 token、或 RH 主站登录指纹。
      var info = e.requestInfo() || {};
      var h = info.headers || info.header || {};
      var raw = "";
      try {
        raw = String(
          h["x-api-key"] ||
            h["X-Api-Key"] ||
            h["x_api_key"] ||
            h["Authorization"] ||
            h["authorization"] ||
            "",
        )
          .replace(/^Bearer\s+/i, "")
          .trim();
      } catch (_) {
        raw = "";
      }
      if (!raw) return null;
      // 兼容 sk- / sk_ 前缀
      var norm = raw;
      if (/^sk_[A-Za-z0-9_-]{8,}$/.test(norm)) norm = "sk-" + norm.substring(3);
      if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(norm)) return null;
      var rec = null;
      try {
        rec = $app.findFirstRecordByData("api_keys", "key_hash", shaHex(norm));
      } catch (_) {
        return null;
      }
      if (!rec) return null;
      // IP 白名单（与图片/视频接口一致）
      var wl = String(rec.get("ip_whitelist") || "").trim();
      if (wl) {
        try {
          var remote = String(e.request.remoteAddr || "");
          var clientIp = remote.split(":")[0];
          var list = wl.split(/[\n,]+/);
          var ipOk = false;
          for (var wi = 0; wi < list.length; wi++) {
            if (list[wi].trim() === clientIp) {
              ipOk = true;
              break;
            }
          }
          if (!ipOk) return { _ipBlocked: true };
        } catch (_) {}
      }
      return rec;
    }

    function wallet(uid) {
      try {
        return $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
      } catch (_) {}
      var rec = new Record($app.findCollectionByNameOrId("pocket_wallet_users"));
      rec.set("user", uid);
      rec.set("balance", 0);
      $app.save(rec);
      return rec;
    }

    function transaction(uid, type, amount, model, remark) {
      try {
        var r = new Record($app.findCollectionByNameOrId("transactions"));
        r.set("user", uid);
        r.set("type", type);
        r.set("amount", amount);
        r.set("model_slug", model);
        r.set("remark", remark || "");
        $app.save(r);
        return r;
      } catch (_) {
        return null;
      }
    }

    function logCall(uid, keyRec, model, cost, status, error) {
      try {
        var r = new Record($app.findCollectionByNameOrId("api_logs"));
        r.set("user", uid);
        var kid = "";
        try {
          kid = String((keyRec && (keyRec.id || (keyRec.get && keyRec.get("id")))) || "");
        } catch (_) {
          kid = "";
        }
        r.set("key_id", kid);
        r.set("key_prefix", keyRec && keyRec.get ? keyRec.get("key_prefix") : "");
        r.set("model", model);
        r.set("cost", cost);
        r.set("job_status", status);
        if (error) r.set("error_message", String(error).substring(0, 1000));
        $app.save(r);
      } catch (_) {}
    }

    var keyRec = null;
    var userWallet = null;
    var balance = 0;
    var used = 0;
    var cost = 0;
    var uid = "";
    var txn = null;
    var job = null;
    var model = "";

    try {
      keyRec = authKey();
      if (!keyRec)
        return e.json(401, {
          error: { type: "invalid_api_key", message: "API key无效" },
          type: "error",
        });
      if (keyRec._ipBlocked) {
        return e.json(403, {
          error: { type: "ip_not_allowed", message: "IP 不在白名单内" },
          type: "error",
        });
      }
      if (String(keyRec.get("status")) !== "enabled") {
        return e.json(403, {
          error: { type: "api_key_disabled", message: "API key已禁用" },
          type: "error",
        });
      }
      // 滑动窗口限流：每个 key 每分钟最多 600 次（约每秒 10 次提交），吃满企业级并发同时保留防盗刷
      try {
        var __rlK = "rl:" + String(keyRec.id || keyRec.get("id") || "k");
        var __rlN = Math.floor(new Date().getTime() / 1000);
        var __st = $app.store();
        var __b = __st.has(__rlK) ? __st.get(__rlK) : { windowStart: __rlN, count: 0 };
        if (__rlN - __b.windowStart >= 60) {
          __b.windowStart = __rlN;
          __b.count = 0;
        }
        __b.count += 1;
        __st.set(__rlK, __b);
        if (__b.count > 600)
          return e.json(429, {
            error: {
              type: "rate_limit_exceeded",
              message: "调用过于频繁，请稍后再试（每分钟最多 600 次）",
            },
            type: "error",
          });
      } catch (_) {}

      var body = e.requestInfo().body || {};
      model = String(body.model || "").trim();
      var cfg = MODELS[model];
      if (!cfg) {
        // 兼容带 provider 前缀
        if (model.indexOf("/") >= 0) {
          var short = model.split("/").pop();
          cfg = MODELS[short];
          if (cfg) model = short;
        }
      }
      if (!cfg) {
        return e.json(400, {
          error: { type: "model_not_found", message: "未知文本模型: " + model },
          type: "error",
          fingerprint: "model_not_found",
        });
      }

      // ===== 管理员模型定价覆盖（固定价 / 下架）=====
      var __llmPo = null;
      try {
        var __llmRecs =
          $app.findRecordsByFilter(
            "model_pricing",
            "slug={:s}",
            "slug",
            1,
            0,
            { s: String(model || "").toLowerCase() },
          ) || [];
        if (__llmRecs.length) {
          var __lr0 = __llmRecs[0];
          __llmPo = {
            enabled: !!__lr0.get("enabled"),
            mode: String(__lr0.get("pricing_mode") || "auto"),
            tin: Number(__lr0.get("text_in")) || 0,
            tout: Number(__lr0.get("text_out")) || 0,
            minc: Number(__lr0.get("min_charge")) || 0,
          };
        }
      } catch (_) {
        __llmPo = null;
      }
      if (__llmPo && !__llmPo.enabled) {
        return e.json(403, {
          error: { type: "model_disabled", message: "该模型已暂停服务，请联系管理员" },
          type: "error",
          message: "该模型已暂停服务，请联系管理员",
        });
      }
      // 动态计费直连渠道（needPrice，如 lecapi Argon/Sol）：站长未在定价页设好单价前不放行（与 api_v1 Messages 网关同口径，
      // 拦的是「预扣与结算单价都没依据」的裸奔状态，设价后自动放行）
      if (
        cfg.needPrice &&
        !(__llmPo && __llmPo.enabled && (__llmPo.tin > 0 || __llmPo.tout > 0))
      ) {
        return e.json(403, {
          error: { type: "model_pricing_missing", message: "该模型暂未开放（站长尚未设置定价），请联系管理员" },
          type: "error",
          message: "该模型暂未开放（站长尚未设置定价），请联系管理员",
          fingerprint: "model_pricing_missing",
        });
      }
      // 固定价：用副本覆盖单价/保底，避免污染共享的 MODELS 表
      if (
        __llmPo &&
        __llmPo.enabled &&
        __llmPo.mode === "fixed" &&
        (__llmPo.tin > 0 || __llmPo.tout > 0 || __llmPo.minc > 0)
      ) {
        cfg = {
          upstream: cfg.upstream,
          max: cfg.max,
          vision: cfg.vision,
          // 官方直连标记必须随覆盖一起带走，否则站长定价后渠道分流会被冲掉（误入会员密钥池租约）
          direct: cfg.direct,
          needPrice: cfg.needPrice,
          in: __llmPo.tin > 0 ? __llmPo.tin : cfg.in,
          out: __llmPo.tout > 0 ? __llmPo.tout : cfg.out,
          base: __llmPo.minc > 0 ? __llmPo.minc : cfg.base,
        };
      }

      var group = String(keyRec.get("group") || "all");
      if (group !== "all" && group !== "text") {
        return e.json(403, {
          error: { type: "model_not_allowed", message: "当前Key无文本模型权限" },
          type: "error",
        });
      }

      uid = String(keyRec.get("user") || "");
      var discount = Number(keyRec.get("group_discount")) || 1;
      var quota = Number(keyRec.get("total_quota")) || 0;
      used = Number(keyRec.get("used_quota")) || 0;

      // 估算 token 用量做预扣：输入按请求文本长度粗估（约 1 token≈1.5 字符，中文按 1 字符≈1 token 取保守值），输出按 max_tokens。
      function __estText() {
        try {
          var msgs = Array.isArray(body.messages) ? body.messages : [];
          var s = "";
          for (var __i = 0; __i < msgs.length; __i++) {
            var c = msgs[__i] && msgs[__i].content;
            if (typeof c === "string") s += c;
            else if (Array.isArray(c)) {
              for (var __j = 0; __j < c.length; __j++) {
                if (c[__j] && typeof c[__j].text === "string") s += c[__j].text;
              }
            }
            if (msgs[__i] && typeof msgs[__i].role === "string") s += msgs[__i].role;
          }
          return s;
        } catch (_) {
          return "";
        }
      }
      var __estInput = Math.ceil(__estText().length / 1.2) + 64;
      var __maxOut = Math.min(Number(body.max_tokens) || cfg.max || 4096, cfg.max || 16384);
      cost = Math.round(tokenCost(cfg, __estInput, __maxOut) * discount * 10000) / 10000;
      var holdCost = cost;

      if (quota > 0 && used + holdCost > quota + 0.0000001) {
        var quotaMsg =
          "该密钥消费已达上限（已用 ¥" +
          used.toFixed(2) +
          " / 上限 ¥" +
          quota.toFixed(2) +
          "），本次最多需 ¥" +
          holdCost.toFixed(2);
        return e.json(402, {
          type: "insufficient_quota",
          code: "quota_exceeded",
          message: quotaMsg,
          need: holdCost,
          balance: used,
          error: { type: "insufficient_quota", message: quotaMsg },
        });
      }

      // 新版计费：直接从钱包实时扣费。total_quota>0 时为该密钥累计消费上限（0=不限）。
      // 原子预扣：事务内重读余额并判断，防止并发请求把余额扣成负数。
      var keyIsFake = !!(keyRec && keyRec._fake);
      var holdOk = false;
      try {
        $app.runInTransaction(function (txApp) {
          var txUser = txApp.findFirstRecordByData("pocket_wallet_users", "user", uid);
          if (!txUser) {
            var uwCol = txApp.findCollectionByNameOrId("pocket_wallet_users");
            txUser = new Record(uwCol);
            txUser.set("user", uid);
            txUser.set("balance", 0);
            txApp.save(txUser);
          }
          var txBal = Number(txUser.get("balance")) || 0;
          // 2026-11-19 新规则：任务消费必须严格低于当前余额才允许转发。
          if (txBal - 0.0000001 <= holdCost) throw new Error("insufficient_balance");
          txUser.set("balance", Math.round((txBal - holdCost) * 10000) / 10000);
          txApp.save(txUser);
          if (quota > 0 && !keyIsFake) {
            var txKey = txApp.findRecordById("api_keys", String(keyRec.id || ""));
            var txUsed = Number(txKey.get("used_quota")) || 0;
            if (txUsed + holdCost > quota + 0.0000001) throw new Error("key_quota_exceeded");
            txKey.set("used_quota", Math.round((txUsed + holdCost) * 10000) / 10000);
            try {
              txKey.set("last_used_at", new Date().toISOString());
            } catch (_) {}
            txApp.save(txKey);
          }
          balance = Math.round((txBal - holdCost) * 10000) / 10000;
          holdOk = true;
        });
      } catch (__holdE) {
        holdOk = false;
      }
      if (!holdOk) {
        var balNow = 0;
        try {
          balNow = Number(wallet(uid).get("balance")) || 0;
        } catch (_) {}
        var balMsg =
          "钱包余额不足，本次最多需 ¥" +
          holdCost.toFixed(2) +
          "，当前余额 ¥" +
          balNow.toFixed(2) +
          "。请充值后再试。";
        return e.json(402, {
          type: "insufficient_quota",
          code: "insufficient_balance",
          message: balMsg,
          need: holdCost,
          balance: balNow,
          error: { type: "insufficient_quota", message: balMsg },
        });
      }
      userWallet = wallet(uid);
      txn = transaction(uid, "consume", holdCost, model, "预扣");
      if (!keyIsFake && !(quota > 0)) {
        try {
          keyRec.set("used_quota", Math.round((used + holdCost) * 10000) / 10000);
          try {
            keyRec.set("last_used_at", new Date().toISOString());
          } catch (_) {}
          $app.save(keyRec);
        } catch (_) {}
      }

      if (asJob) {
        job = new Record($app.findCollectionByNameOrId("woodpecker_llm_jobs"));
        job.set("user", uid);
        job.set("key_id", keyRec.id);
        job.set("model", model);
        job.set("status", "running");
        job.set("cost", cost);
        $app.save(job);
      }

      var upstreamKey = "";
      var __leaseStore = $app.store();
      var __leaseCounterKey = "";
      var __leaseHeld = false;
      // MiniMax 官方直连渠道：站点级共享 Key（站点设置 MINIMAX_API_KEY），完全绕开会员密钥池与租约计数。
      // Key 未配置时直接抛 channel_not_configured（预扣在失败回退里自动退回，不扣费）。
      var __mmxKey = "";
      var __directName = "";
      var __directUrl = "";
      if (cfg.direct === "minimax") {
        __directName = "MiniMax 官方";
        __directUrl =
          String(readSetting("MINIMAX_CHAT_UPSTREAM_URL") || "").trim() ||
          "https://api.minimaxi.com/v1/chat/completions";
      } else if (cfg.direct === "1a2") {
        __directName = "1a2 聚合";
        __directUrl =
          String(readSetting("NEWAPI_TEXT_UPSTREAM_URL") || "").trim() ||
          "https://1a2.cn/v1/chat/completions";
      } else if (cfg.direct === "lec") {
        // lecapi 文本直连（gemini-4-neon 等）：与视频渠道同站点，可用 LEC_CHAT_UPSTREAM_URL 覆盖上游地址
        __directName = "lecapi";
        __directUrl =
          String(readSetting("LEC_CHAT_UPSTREAM_URL") || "").trim() ||
          "https://api.lecapi.net/v1/chat/completions";
      }
      if (cfg.direct) {
        // lec 渠道密钥：优先 LEC_CHAT_KEY，未配置时回退复用视频渠道 LEC_VIDEO_KEY（同一 lecapi 站点密钥）
        var __dkVal =
          cfg.direct === "lec"
            ? readSetting("LEC_CHAT_KEY") || readSetting("LEC_VIDEO_KEY")
            : readSetting(cfg.direct === "1a2" ? "NEWAPI_TEXT_KEY" : "MINIMAX_API_KEY");
        __mmxKey = String(__dkVal || "").trim();
        if (!__mmxKey)
          throw {
            code: "channel_not_configured",
            message: __directName + "渠道密钥未配置，请联系管理员在站点设置中填写",
          };
        upstreamKey = __mmxKey;
      }
      if (uid && !__mmxKey) {
        try {
          var __hasAssigned0 =
            $app.findRecordsByFilter(
              "rh_key_pool",
              "assigned_to={:u} && status={:s}",
              "-assigned_at",
              1,
              0,
              { u: uid, s: "assigned" },
            ) || [];
          if (!__hasAssigned0.length) {
            var __assignLk0 = "rh_text_assign_lock:" + uid;
            if (!__leaseStore.has(__assignLk0)) {
              __leaseStore.set(__assignLk0, "1");
              try {
                resolveUpstreamKey(uid);
              } finally {
                try {
                  __leaseStore.remove(__assignLk0);
                } catch (_) {}
              }
            }
          }
        } catch (_) {}
      }
      // 并发限制已全部交给本地 App 执行：服务端不再排队、不再设每 Key 上限。
      // 名下通道只做一次负载均衡，选在途最少的一把，选完立即放行。
      var __assignedPool = [];
      try {
        // 官方直连渠道不读会员密钥池（防把 RH 渠道 Key 覆盖到共享 Key 上）
        if (__mmxKey) throw new Error("__skip_pool__");
        __assignedPool =
          $app.findRecordsByFilter(
            "rh_key_pool",
            "assigned_to={:u} && status={:s}",
            "assigned_at",
            200,
            0,
            { u: uid, s: "assigned" },
          ) || [];
      } catch (_) {
        __assignedPool = [];
      }
      // 任务映射：按绑定顺序填满第一把（在跑 5 个）再溢出第二把；全部达到 5 个时退化选最少的一把放行。
      var __softCap = 5;
      var __candidate = "",
        __candidateId = "",
        __candidateInflight = 0;
      var __fbKey = "",
        __fbId = "",
        __fbInflight = 1e12;
      for (var __pi = 0; __pi < __assignedPool.length; __pi++) {
        var __poolKey = String(__assignedPool[__pi].get("key_value") || "");
        var __poolId = String(
          __assignedPool[__pi].id ||
            (__assignedPool[__pi].get && __assignedPool[__pi].get("id")) ||
            "",
        );
        if (!__poolKey || !__poolId) continue;
        var __counterKey = "rh_upstream_inflight:" + __poolId,
          __inflight = 0;
        try {
          __inflight =
            Number(__leaseStore.has(__counterKey) ? __leaseStore.get(__counterKey) : 0) || 0;
        } catch (_) {
          __inflight = 0;
        }
        if (__inflight < __softCap && !__candidate) {
          __candidate = __poolKey;
          __candidateId = __poolId;
          __candidateInflight = __inflight;
        }
        if (__inflight < __fbInflight) {
          __fbInflight = __inflight;
          __fbKey = __poolKey;
          __fbId = __poolId;
        }
      }
      if (!__candidate && __fbKey) {
        __candidate = __fbKey;
        __candidateId = __fbId;
        __candidateInflight = __fbInflight;
      }
      if (__candidate && __candidateId) {
        upstreamKey = __candidate;
        __leaseCounterKey = "rh_upstream_inflight:" + __candidateId;
        try {
          __leaseStore.set(__leaseCounterKey, __candidateInflight + 1);
        } catch (_) {}
      }
      if (!upstreamKey) {
        var ePool = new Error("Key 已发完，请联系管理员");
        ePool.code = "key_pool_exhausted";
        throw ePool;
      }
      function __releaseUpstreamLease() {
        if (!__leaseCounterKey) return;
        try {
          var __curLease =
            Number(__leaseStore.has(__leaseCounterKey) ? __leaseStore.get(__leaseCounterKey) : 0) ||
            0;
          __leaseStore.set(__leaseCounterKey, Math.max(0, __curLease - 1));
        } catch (_) {}
        __leaseCounterKey = "";
      }
      // 官方直连渠道固定走各自的官方站（MiniMax 可用 MINIMAX_CHAT_UPSTREAM_URL 覆盖，
      // 1a2 文本可用 NEWAPI_TEXT_UPSTREAM_URL 覆盖）
      var upstreamUrl = __mmxKey
        ? __directUrl
        : resolveUpstreamUrl();
      if (!upstreamUrl) {
        __releaseUpstreamLease();
        var eUrl = new Error("服务端未配置文本上游地址");
        eUrl.code = "text_gateway_url_not_configured";
        throw eUrl;
      }

      var messages = Array.isArray(body.messages) ? body.messages : [];
      // 上游始终用非流式调用：SSE 在 $http.send 下无法可靠逐块透传，且非流式才能拿到 usage 做精确计费。
      // 客户端要 stream 时，在拿到完整结果后再包装成 OpenAI SSE 一次性回传（见下方返回分支）。
      var wantStream = body.stream === true || String(body.stream || "").toLowerCase() === "true";
      var payload = {
        model: cfg.upstream,
        messages: messages,
        max_tokens: Math.min(Number(body.max_tokens) || cfg.max, cfg.max),
        stream: false,
      };
      if (body.temperature !== undefined && body.temperature !== null && body.temperature !== "") {
        payload.temperature = Number(body.temperature);
      }

      var res = null;
      try {
        res = $http.send({
          url: upstreamUrl,
          method: "POST",
          headers: {
            Authorization: "Bearer " + upstreamKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
          timeout: 600,
        });
      } finally {
        __releaseUpstreamLease();
      }

      var raw = "";
      try {
        raw = String((res && res.raw) || "");
      } catch (_) {
        raw = "";
      }
      if (!res || res.statusCode < 200 || res.statusCode >= 300) {
        var __upMsg0 = raw;
        try {
          var __upErr0 = JSON.parse(raw);
          if (__upErr0 && __upErr0.error) {
            __upMsg0 = String(
              __upErr0.error.message ||
                __upErr0.error.msg ||
                __upErr0.message ||
                raw,
            );
          }
        } catch (_) {}
        var __low0 = String(__upMsg0).toLowerCase();
        if (
          __low0.indexOf("余额") >= 0 ||
          __low0.indexOf("insufficient") >= 0 ||
          __low0.indexOf("balance") >= 0 ||
          __low0.indexOf("点数") >= 0 ||
          __low0.indexOf("积分") >= 0
        ) {
          throw {
            code: "rh_insufficient_balance",
            message: __mmxKey
              ? "上游" + (__directName || "官方") + "账户余额不足，请联系管理员充值（" + (__directName || "官方") + "账户）"
              : "上游文本模型账户额度不足，请联系管理员充值（RunningHub 企业版余额）",
          };
        }
        if (__low0.indexOf("内容") >= 0 || __low0.indexOf("audit") >= 0 || __low0.indexOf("moderation") >= 0) {
          throw { code: "rh_content_audit", message: "内容未通过上游安全审查，请修改后重试" };
        }
        throw {
          code: "text_upstream_failed",
          message: "文本上游调用失败: " + String(__upMsg0).substring(0, 200),
        };
      }

      var data = null;
      try {
        data = JSON.parse(raw || "{}");
      } catch (_) {
        data = null;
      }
      // 上游可能返回 200 但体里带 error（例如额度不足、内容审核），不能当成「返回异常」笼统报错
      if (data && data.error && !data.choices) {
        var __upMsg1 = String(
          data.error.message || data.error.msg || data.message || raw,
        );
        var __low1 = __upMsg1.toLowerCase();
        if (
          __low1.indexOf("余额") >= 0 ||
          __low1.indexOf("insufficient") >= 0 ||
          __low1.indexOf("balance") >= 0 ||
          __low1.indexOf("点数") >= 0
        ) {
          throw {
            code: "rh_insufficient_balance",
            message: __mmxKey
              ? "上游" + (__directName || "官方") + "账户余额不足，请联系管理员充值（" + (__directName || "官方") + "账户）"
              : "上游文本模型账户额度不足，请联系管理员充值（RunningHub 企业版余额）",
          };
        }
        if (__low1.indexOf("内容") >= 0 || __low1.indexOf("audit") >= 0 || __low1.indexOf("moderation") >= 0) {
          throw { code: "rh_content_audit", message: "内容未通过上游安全审查，请修改后重试" };
        }
        throw { code: "text_upstream_bad_response", message: __upMsg1 };
      }
      if (!data || !data.choices) {
        throw { code: "text_upstream_bad_response", message: "文本上游返回异常" };
      }

      // 清掉 markdown 围栏，方便分镜 JSON 解析
      try {
        for (var ci = 0; ci < data.choices.length; ci++) {
          var ch = data.choices[ci] || {};
          var msg = ch.message || {};
          var ct = String(msg.content || "");
          while (true) {
            var before = ct;
            ct = ct.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "");
            if (ct === before) break;
          }
          msg.content = ct.trim();
          data.choices[ci].message = msg;
        }
      } catch (_) {}

      if (!data.id) data.id = "chatcmpl_" + new Date().getTime();
      if (!data.object) data.object = "chat.completion";
      if (!data.created) data.created = Math.floor(new Date().getTime() / 1000);
      data.model = model;

      // 按真实 token 用量结算最终费用（预存模式：调整该密钥已用量，多退少不补——真实费用不会超过预扣）。
      var finalCost = cost;
      try {
        var __u = (data && data.usage) || {};
        var __inTok = Number(__u.prompt_tokens || __u.input_tokens || __u.promptTokens || 0) || 0;
        var __outTok =
          Number(__u.completion_tokens || __u.output_tokens || __u.completionTokens || 0) || 0;
        var __crTok =
          Number(
            (__u.prompt_tokens_details && __u.prompt_tokens_details.cached_tokens) ||
              __u.cache_read_input_tokens ||
              0,
          ) || 0;
        if (__inTok > 0 || __outTok > 0) {
          var __floor = cfg.direct === "lec" ? 0.0001 : (Number(cfg.base) || 0.01);
          finalCost = Math.max(
            __floor,
            Math.round(tokenCost(cfg, __inTok, __outTok, __crTok) * discount * 10000) / 10000,
          );
        } else if (data && data.billing && Number(data.billing.charged_amount) > 0) {
          var __lecBill = Number(data.billing.charged_amount);
          finalCost = Math.max(
            0.0001,
            Math.round(__lecBill * 1.5 * discount * 10000) / 10000,
          );
        }
      } catch (_) {}
      data.billing = { cost: finalCost, currency: "CNY", held: holdCost };
      // 按实际用量结算：预扣多了退差，实际超了补扣（补差时原子读余额，最多扣到 0，不允许负）。
      var __diff = Math.round((finalCost - holdCost) * 10000) / 10000;
      if (__diff < 0) {
        // 退差
        try {
          var __back = -__diff;
          if (!keyIsFake) {
            var __uq = Number(keyRec.get("used_quota")) || 0;
            keyRec.set("used_quota", Math.max(0, Math.round((__uq - __back) * 10000) / 10000));
            $app.save(keyRec);
          }
          var __w = wallet(uid);
          var __wb = Number(__w.get("balance")) || 0;
          __w.set("balance", Math.round((__wb + __back) * 10000) / 10000);
          $app.save(__w);
          transaction(uid, "refund", __back, model, "按实际用量退差");
        } catch (_) {}
      } else if (__diff > 0) {
        // 补差：实际费用高于预扣，原子扣款
        try {
          var __actualExtra = __diff;
          $app.runInTransaction(function (txApp) {
            var txU = txApp.findFirstRecordByData("pocket_wallet_users", "user", uid);
            if (!txU) {
              var uwc = txApp.findCollectionByNameOrId("pocket_wallet_users");
              txU = new Record(uwc);
              txU.set("user", uid);
              txU.set("balance", 0);
              txApp.save(txU);
            }
            var tb = Number(txU.get("balance")) || 0;
            if (tb < __actualExtra - 0.0000001) __actualExtra = tb; // 余额不足，有多少扣多少
            txU.set("balance", Math.round((tb - __actualExtra) * 10000) / 10000);
            txApp.save(txU);
          });
          if (!keyIsFake) {
            var __uq2 = Number(keyRec.get("used_quota")) || 0;
            keyRec.set("used_quota", Math.round((__uq2 + __actualExtra) * 10000) / 10000);
            $app.save(keyRec);
          }
          if (__actualExtra > 0)
            transaction(uid, "consume", __actualExtra, model, "按实际用量补差");
        } catch (_) {}
      }
      cost = finalCost;

      // 预扣流水保持原 holdCost 金额，只更新备注；补差/退差已由上面的独立流水记录。
      // 若把原流水金额改成 finalCost，再叠加补差流水，会导致流水合计与汇总消费重复计算。
      if (txn) {
        try {
          txn.set("remark", "文本模型调用成功");
          $app.save(txn);
        } catch (_) {}
      }
      logCall(uid, keyRec, model, finalCost, "success", "");

      if (job) {
        job.set("status", "success");
        job.set("response", data);
        $app.save(job);
        return e.json(202, { id: job.id, status: "success", response: data });
      }
      // 流式客户端：把非流式完整结果包装成 OpenAI SSE 一次性回传。
      // 拆剧本工具默认 stream=true，若直接把上游 SSE 当 JSON 解析会 502；这里统一兼容。
      if (wantStream) {
        var __chunkId = data.id || "chatcmpl_" + new Date().getTime();
        var __sMsg = (data.choices && data.choices[0] && data.choices[0].message) || {};
        var __content = String(__sMsg.content || "");
        var __reasoning = String(__sMsg.reasoning_content || __sMsg.reasoning || "");
        var __sParts = [];
        if (__reasoning) {
          __sParts.push(
            "data: " +
              JSON.stringify({
                id: __chunkId,
                object: "chat.completion.chunk",
                created: data.created || Math.floor(new Date().getTime() / 1000),
                model: model,
                choices: [
                  {
                    index: 0,
                    delta: { reasoning_content: __reasoning },
                    finish_reason: null,
                  },
                ],
              }) +
              "\n\n",
          );
        }
        if (__content) {
          __sParts.push(
            "data: " +
              JSON.stringify({
                id: __chunkId,
                object: "chat.completion.chunk",
                created: data.created || Math.floor(new Date().getTime() / 1000),
                model: model,
                choices: [{ index: 0, delta: { content: __content }, finish_reason: null }],
              }) +
              "\n\n",
          );
        }
        var __usage = data.usage || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
        __sParts.push(
          "data: " +
            JSON.stringify({
              id: __chunkId,
              object: "chat.completion.chunk",
              created: data.created || Math.floor(new Date().getTime() / 1000),
              model: model,
              choices: [
                {
                  index: 0,
                  delta: {},
                  finish_reason:
                    (data.choices && data.choices[0] && data.choices[0].finish_reason) || "stop",
                },
              ],
            }) +
            "\n\n",
        );
        // 带 usage 的收尾 chunk（OpenAI stream_options.include_usage 约定）
        __sParts.push(
          "data: " +
            JSON.stringify({
              id: __chunkId,
              object: "chat.completion.chunk",
              created: data.created || Math.floor(new Date().getTime() / 1000),
              model: model,
              choices: [],
              usage: __usage,
            }) +
            "\n\n",
        );
        __sParts.push("data: [DONE]\n\n");
        e.response.header().set("content-type", "text/event-stream; charset=utf-8");
        e.response.header().set("cache-control", "no-cache");
        e.response.header().set("connection", "keep-alive");
        return e.string(200, __sParts.join(""));
      }
      return e.json(200, data);
    } catch (err) {
      var code = "";
      var msg = "";
      try {
        if (err && typeof err === "object") {
          code = String(err.code || "");
          msg = String(err.message || err);
        } else {
          msg = String((err && err.message) || err);
        }
      } catch (_) {
        msg = "text_service_failed";
      }

      // 失败回退：把本次预扣的金额退回钱包，并回退密钥已用量
      try {
        var __rollback = typeof holdCost !== "undefined" && holdCost ? holdCost : cost;
        if (__rollback > 0) {
          try {
            var __wr = wallet(uid);
            var __wb = Number(__wr.get("balance")) || 0;
            __wr.set("balance", Math.round((__wb + __rollback) * 10000) / 10000);
            $app.save(__wr);
            transaction(uid, "refund", __rollback, model || "unknown", "调用失败退款");
          } catch (_) {}
        }
        if (keyRec && !keyRec._fake) {
          try {
            var usedNow = Number(keyRec.get("used_quota")) || 0;
            keyRec.set(
              "used_quota",
              Math.max(0, Math.round((usedNow - __rollback) * 10000) / 10000),
            );
            $app.save(keyRec);
          } catch (_) {}
        }
        if (txn) {
          try {
            txn.set("remark", "调用失败（已退款）");
            $app.save(txn);
          } catch (_) {}
        }
        if (job) {
          try {
            job.set("status", "failed");
            job.set("error_message", String(msg).substring(0, 500));
            $app.save(job);
          } catch (_) {}
        }
        if (keyRec) logCall(uid, keyRec, model || "unknown", 0, "failed", msg);
      } catch (_) {}

      if (code === "queue_timeout") {
        var __queueMessage = "上游 Key 排队超时，请稍后重试";
        return e.json(503, {
          type: "error",
          error: { type: "queue_timeout", message: __queueMessage },
          message: __queueMessage,
          fingerprint: "queue_timeout",
        });
      }
      if (code === "channel_not_configured") {
        return e.json(503, {
          type: "error",
          error: { type: "channel_not_configured", message: msg },
          message: msg,
          fingerprint: "channel_not_configured",
        });
      }
      if (
        code === "upstream_key_busy" ||
        code === "key_pool_exhausted" ||
        code === "no_rh_key" ||
        msg.indexOf("Key 已发完") >= 0
      ) {
        var __poolMessage = __balReleaseHint(uid) || "Key 已发完，请联系管理员";
        return e.json(503, {
          type: "error",
          error: { type: "key_pool_exhausted", message: __poolMessage },
          message: __poolMessage,
          fingerprint: "key_pool_exhausted",
        });
      }
      return e.json(502, {
        type: "error",
        error: { type: "text_service_failed", message: msg || "豆芽AI文本服务暂时不可用" },
        fingerprint: fp(code || msg),
      });
    }
  };
}

// OpenAI 兼容 + 豆芽历史路径
routerAdd("POST", "/api/douya/chat/completions", makeDouyaChat());
routerAdd("POST", "/api/lvya/chat/completions", makeDouyaChat());
routerAdd("POST", "/api/mj/chat/completions", makeDouyaChat());
routerAdd("POST", "/api/openai/v1/chat/completions", makeDouyaChat());
routerAdd("POST", "/v1/chat/completions", makeDouyaChat());
routerAdd("POST", "/v1/chat/jobs", makeDouyaChat());
routerAdd("POST", "/api/woodpecker/models/chat/completions", makeDouyaChat());
routerAdd("POST", "/api/woodpecker/models/chat/jobs", makeDouyaChat());

routerAdd("GET", "/v1/chat/jobs/{id}", function (e) {
  try {
    function shaHex(s) {
      var bytes = $security.sha256(String(s || ""));
      var hex = "";
      for (var i = 0; i < bytes.length; i++) {
        var v = bytes[i] & 0xff;
        var h = v.toString(16);
        if (h.length < 2) h = "0" + h;
        hex += h;
      }
      return hex;
    }
    var info = e.requestInfo() || {},
      headers = info.headers || info.header || {},
      raw = "";
    try {
      raw = String(
        headers["x-api-key"] ||
          headers["X-Api-Key"] ||
          headers["x_api_key"] ||
          headers.authorization ||
          headers.Authorization ||
          "",
      )
        .replace(/^Bearer\s+/i, "")
        .trim();
    } catch (_) {}
    if (/^sk_[A-Za-z0-9_-]{8,}$/.test(raw)) raw = "sk-" + raw.substring(3);
    if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(raw))
      return e.json(401, {
        error: { type: "invalid_api_key", message: "API key无效" },
        fingerprint: "invalid_api_key",
      });
    var keyRec = null;
    try {
      keyRec = $app.findFirstRecordByData("api_keys", "key_hash", shaHex(raw));
    } catch (_) {
      keyRec = null;
    }
    if (!keyRec || String(keyRec.get("status") || "") !== "enabled")
      return e.json(401, {
        error: { type: "invalid_api_key", message: "API key无效" },
        fingerprint: "invalid_api_key",
      });
    var job = $app.findRecordById("woodpecker_llm_jobs", e.request.pathValue("id"));
    if (String(job.get("user") || "") !== String(keyRec.get("user") || ""))
      return e.json(404, {
        error: { type: "job_not_found", message: "任务不存在" },
        fingerprint: "job_not_found",
      });
    return e.json(200, {
      id: job.id,
      status: job.get("status"),
      response: job.get("response"),
      error: job.get("error_message"),
      cost: job.get("cost"),
    });
  } catch (_) {
    return e.json(404, {
      error: { type: "job_not_found", message: "任务不存在" },
      fingerprint: "job_not_found",
    });
  }
});
