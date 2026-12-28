/// <reference path="../pb_data/types.d.ts" />
// 语音合成网关：POST /v1/audio/speech（MiniMax 官方直连渠道，2026-11-24 站长接入）
// 货号：mmx-tts-turbo（别名 minimax-tts-turbo）→ 上游 speech-2.8-turbo。
// 口径与 apigoto 生图渠道一致：站点级共享 Key（站点设置 MINIMAX_API_KEY），会员无需绑定任何上游密钥。
// 官方回传的是 HEX 编码音频（不是直链），服务端解码后存 douya_out_files，返回本站公开直链（7 天懒清理）。
// 计费：按输入字符数计费，单价读站点设置 MINIMAX_TTS_PRICE（元/千字符，默认 0.2），单次保底 0.02 元。
// 失败一律全额退回预扣；5xx 带 {error, message, fingerprint} 三字段。
// 注意：鉴权/计费辅助函数按平台惯例在本回调内内联（Goja 顶层函数不跨回调共享，禁止抽公共文件）。

function makeDouyaTts() {
  return function (e) {
    function shaHex(s) {
      // 与 console 创建密钥、api_v1/llm_v1 鉴权同一套算法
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
    function authKey() {
      // 与文本/图片网关同规则：只认控制台创建的豆芽 sk- Key（Bearer 或 x-api-key 头）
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
        r.set("key_id", String((keyRec && keyRec.id) || ""));
        r.set("key_prefix", keyRec && keyRec.get ? keyRec.get("key_prefix") : "");
        r.set("model", model);
        r.set("cost", cost);
        r.set("job_status", status);
        if (error) r.set("error_message", String(error).substring(0, 1000));
        $app.save(r);
      } catch (_) {}
    }
    function fp(m) {
      return String(m || "").substring(0, 80);
    }
    // HEX → bytes（上游默认回传 HEX 编码音频）。非 HEX 时兜底走 Base64 分块解码（防上游改编码行为）。
    function decodeAudio(p) {
      var s = String(p || "").replace(/\s+/g, "");
      if (!s) return null;
      if (/^[0-9a-fA-F]+$/.test(s) && s.length % 2 === 0) {
        var out = new Uint8Array(s.length / 2);
        var CHUNK = 65536;
        for (var off = 0; off < s.length; off += CHUNK) {
          var seg = s.substring(off, off + CHUNK);
          for (var n = 0; n + 2 <= seg.length; n += 2)
            out[off / 2 + n / 2] = parseInt(seg.substring(n, n + 2), 16);
        }
        return out;
      }
      var sA = s.replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/=]/g, "");
      while (sA.length % 4 !== 0) sA += "=";
      var CHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      var MA = new Array(128);
      for (var za = 0; za < 128; za++) MA[za] = -1;
      for (var zb = 0; zb < 64; zb++) MA[CHA.charCodeAt(zb)] = zb;
      var Lb = sA.length,
        pad = 0;
      if (Lb > 1 && sA.charAt(Lb - 1) === "=") pad++;
      if (Lb > 2 && sA.charAt(Lb - 2) === "=") pad++;
      var outA = new Uint8Array((Lb / 4) * 3 - pad);
      var wi2 = 0;
      for (var off2 = 0; off2 < Lb; off2 += 4096) {
        var seg2 = sA.substring(off2, off2 + 4096);
        var n2 = 0;
        while (n2 + 4 <= seg2.length) {
          var aA = MA[seg2.charCodeAt(n2++)],
            bA = MA[seg2.charCodeAt(n2++)];
          var c1 = seg2.charCodeAt(n2++),
            c2 = seg2.charCodeAt(n2++);
          var cA = c1 === 61 ? -2 : MA[c1];
          var dA = c2 === 61 ? -2 : MA[c2];
          if (aA < 0 || bA < 0 || cA === -1 || dA === -1) continue;
          outA[wi2++] = (aA << 2) | (bA >> 4);
          if (cA >= 0) outA[wi2++] = ((bA & 15) << 4) | (cA >> 2);
          if (cA >= 0 && dA >= 0) outA[wi2++] = ((cA & 3) << 6) | dA;
        }
      }
      return outA.subarray(0, wi2);
    }
    // 音频转存本站公开直链（douya_out_files 与生图成品共池：懒清理 7 天、记录 API 全关、按 URL 公开可读）
    function selfHostAudio(bytes, ext, uid) {
      var col = null;
      try {
        col = $app.findCollectionByNameOrId("douya_out_files");
      } catch (_) {
        col = null;
      }
      if (!col) return { err: "成品存储未就绪" };
      var now = new Date().getTime();
      try {
        var old = $app.findRecordsByFilter(
          "douya_out_files",
          "sec < " + (now - 7 * 24 * 3600 * 1000),
          "+sec",
          100,
          0,
          null,
        );
        for (var oi = 0; oi < old.length; oi++) {
          try {
            $app.delete(old[oi]);
          } catch (_) {}
        }
      } catch (_) {}
      var rec = new Record(col);
      rec.set("image", $filesystem.fileFromBytes(bytes, "t" + now + "." + ext));
      rec.set("src", "mmx-tts-turbo");
      rec.set("uid", String(uid || "").substring(0, 40));
      rec.set("sec", now);
      $app.save(rec);
      var fname = String(rec.get("image") || "");
      var base = String(readSetting("SELF_HOST_BASE_URL") || "").trim();
      while (base.length > 1 && base.substring(base.length - 1) === "/")
        base = base.substring(0, base.length - 1);
      base = base || "https://douyaai.apps.vibex.cn/__pb";
      if (!base || !fname) {
        try {
          $app.delete(rec);
        } catch (_) {}
        return { err: "成品直链拼不出来" };
      }
      return { url: base + "/api/files/douya_out_files/" + String(rec.id) + "/" + encodeURIComponent(fname) };
    }

    var keyRec = null,
      uid = "",
      model = "mmx-tts-turbo",
      holdCost = 0,
      txn = null;
    try {
      keyRec = authKey();
      if (!keyRec)
        return e.json(401, {
          type: "error",
          error: { type: "invalid_api_key", message: "API key无效" },
          fingerprint: "invalid_api_key",
        });
      if (keyRec._ipBlocked)
        return e.json(403, {
          type: "error",
          error: { type: "ip_not_allowed", message: "IP 不在白名单内" },
          fingerprint: "ip_not_allowed",
        });
      if (String(keyRec.get("status")) !== "enabled")
        return e.json(403, {
          type: "error",
          error: { type: "api_key_disabled", message: "API key已禁用" },
          fingerprint: "api_key_disabled",
        });

      var body = e.requestInfo().body || {};
      var wantModel = String(body.model || "mmx-tts-turbo").trim().toLowerCase();
      if (wantModel !== "mmx-tts-turbo" && wantModel !== "minimax-tts-turbo")
        return e.json(400, {
          type: "error",
          error: { type: "model_not_found", message: "未知语音合成货号: " + wantModel },
          fingerprint: "tts_model_not_found",
        });

      // 管理员下架拦截（model_pricing，与文本/图片同一张定价覆盖表）
      try {
        var poRecs =
          $app.findRecordsByFilter("model_pricing", "slug={:s}", "slug", 1, 0, { s: model }) || [];
        var minCharge = 0.02;
        if (poRecs.length) {
          if (!poRecs[0].get("enabled"))
            return e.json(403, {
              type: "error",
              error: { type: "model_disabled", message: "该模型已暂停服务，请联系管理员" },
              fingerprint: "model_disabled",
            });
          minCharge = Number(poRecs[0].get("min_charge")) || 0.02;
        }
      } catch (_) {
        var minCharge = 0.02;
      }

      var group = String(keyRec.get("group") || "all");
      if (group !== "all" && group !== "tts" && group !== "audio")
        return e.json(403, {
          type: "error",
          error: { type: "model_not_allowed", message: "当前Key无语音合成权限" },
          fingerprint: "model_not_allowed",
        });

      var text = String(body.input || body.text || "").trim();
      if (!text)
        return e.json(400, {
          type: "error",
          error: { type: "invalid_request_error", message: "input（待合成文本）不能为空" },
          fingerprint: "tts_empty_input",
        });
      if (text.length > 10000)
        return e.json(400, {
          type: "error",
          error: { type: "invalid_request_error", message: "单次合成文本不能超过 10000 字符" },
          fingerprint: "tts_text_too_long",
        });

      var pricePer1k = Number(readSetting("MINIMAX_TTS_PRICE")) || 0.2;
      var discount = Number(keyRec.get("group_discount")) || 1;
      holdCost = Math.max(
        (typeof minCharge === "number" ? minCharge : 0.02) || 0.02,
        Math.round(((text.length / 1000) * pricePer1k * discount) * 10000) / 10000,
      );

      // 余额与密钥上限校验 + 原子预扣（与文本网关同规则：严格低于余额才放行，防并发扣负）
      uid = String(keyRec.get("user") || "");
      var quota = Number(keyRec.get("total_quota")) || 0;
      var used = Number(keyRec.get("used_quota")) || 0;
      if (quota > 0 && used + holdCost > quota + 0.0000001)
        return e.json(402, {
          type: "insufficient_quota",
          code: "quota_exceeded",
          message: "该密钥消费已达上限，本次需 ¥" + holdCost.toFixed(2),
          error: { type: "insufficient_quota", message: "该密钥消费已达上限" },
          fingerprint: "quota_exceeded",
        });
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
          if (txBal - 0.0000001 <= holdCost) throw new Error("insufficient_balance");
          txUser.set("balance", Math.round((txBal - holdCost) * 10000) / 10000);
          txApp.save(txUser);
          if (quota > 0) {
            var txKey = txApp.findRecordById("api_keys", String(keyRec.id || ""));
            var txUsed = Number(txKey.get("used_quota")) || 0;
            if (txUsed + holdCost > quota + 0.0000001) throw new Error("key_quota_exceeded");
            txKey.set("used_quota", Math.round((txUsed + holdCost) * 10000) / 10000);
            try {
              txKey.set("last_used_at", new Date().toISOString());
            } catch (_) {}
            txApp.save(txKey);
          }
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
          "钱包余额不足，本次需 ¥" + holdCost.toFixed(2) + "，当前余额 ¥" + balNow.toFixed(2) + "。";
        return e.json(402, {
          type: "insufficient_quota",
          code: "insufficient_balance",
          message: balMsg,
          error: { type: "insufficient_quota", message: balMsg },
          fingerprint: "insufficient_balance",
        });
      }
      if (!(quota > 0)) {
        try {
          keyRec.set("used_quota", Math.round((used + holdCost) * 10000) / 10000);
          try {
            keyRec.set("last_used_at", new Date().toISOString());
          } catch (_) {}
          $app.save(keyRec);
        } catch (_) {}
      }
      txn = transaction(uid, "consume", holdCost, model, "预扣");

      var chKey = String(readSetting("MINIMAX_API_KEY") || "").trim();
      if (!chKey)
        throw {
          code: "channel_not_configured",
          message: "MiniMax 官方渠道密钥未配置，请联系管理员在站点设置中填写",
        };

      // 官方参数映射：voice 支持官方音色 ID（默认 male-qn-qingse 青涩青年音）；speed 0.5~2；格式 mp3/pcm/wav/flac
      var fmt = String(body.response_format || body.format || "mp3").toLowerCase();
      if (fmt !== "mp3" && fmt !== "pcm" && fmt !== "wav" && fmt !== "flac") fmt = "mp3";
      var spd = Number(body.speed);
      if (!(spd >= 0.5 && spd <= 2)) spd = 1;
      var payload = {
        model: "speech-2.8-turbo",
        text: text,
        voice_setting: {
          voice_id: String(body.voice || body.voice_id || "male-qn-qingse").substring(0, 60),
          speed: spd,
        },
        audio_setting: { format: fmt },
      };
      var sr = Number(body.sample_rate);
      if (sr > 0) payload.audio_setting.sample_rate = sr;
      var br = Number(body.bitrate);
      if (br > 0) payload.audio_setting.bitrate = br;

      var up =
        String(readSetting("MINIMAX_TTS_UPSTREAM_URL") || "").trim() ||
        "https://api.minimaxi.com/v1/t2a_v2";
      var res = $http.send({
        url: up,
        method: "POST",
        headers: { Authorization: "Bearer " + chKey, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        timeout: 300,
      });
      var raw = "";
      try {
        raw = String((res && res.raw) || "");
      } catch (_) {
        raw = "";
      }
      if (!res || res.statusCode < 200 || res.statusCode >= 300) {
        var upMsg = raw.substring(0, 300);
        try {
          var upErr = JSON.parse(raw);
          upMsg = String(
            (upErr.base_resp && upErr.base_resp.status_msg) ||
              (upErr.error && (upErr.error.message || upErr.error.msg)) ||
              upErr.message ||
              upMsg,
          );
        } catch (_) {}
        var low = String(upMsg).toLowerCase();
        if (
          String(upMsg).indexOf("余额") >= 0 ||
          low.indexOf("insufficient") >= 0 ||
          low.indexOf("balance") >= 0 ||
          low.indexOf("限额") >= 0
        )
          throw {
            code: "rh_insufficient_balance",
            message: "上游 MiniMax 官方账户余额不足，请联系管理员充值（MiniMax 开放平台账户）",
          };
        if (low.indexOf("audit") >= 0 || low.indexOf("sensitive") >= 0 || upMsg.indexOf("敏感") >= 0)
          throw { code: "tts_content_audit", message: "文本未通过上游安全审查，请修改后重试" };
        throw { code: "tts_upstream_failed", message: "语音合成上游调用失败: " + String(upMsg).substring(0, 200) };
      }
      var data = null;
      try {
        data = JSON.parse(raw || "{}");
      } catch (_) {
        data = null;
      }
      if (!data || !data.data || !data.data.audio) {
        var bm = (data && data.base_resp && data.base_resp.status_msg) || "语音合成上游返回异常";
        var bc = (data && data.base_resp && Number(data.base_resp.status_code)) || -1;
        // 额度类 status_code：1008 余额不足 / 2056 触发限流，给明确文案
        if (bc === 1008)
          throw {
            code: "rh_insufficient_balance",
            message: "上游 MiniMax 官方账户余额不足，请联系管理员充值（MiniMax 开放平台账户）",
          };
        throw { code: "tts_upstream_bad_response", message: String(bm) + "（状态码 " + bc + "）" };
      }
      var bytes = decodeAudio(data.data.audio);
      if (!bytes || !bytes.length)
        throw { code: "tts_upstream_bad_response", message: "语音数据解码为空" };
      var host = selfHostAudio(bytes, fmt, uid);
      if (host.err) throw { code: "tts_selfhost_failed", message: host.err };

      // 按字符计费为确定性金额：预扣即实付，无退补差。
      if (txn) {
        try {
          txn.set("remark", "语音合成成功");
          $app.save(txn);
        } catch (_) {}
      }
      logCall(uid, keyRec, model, holdCost, "success", "");
      var mimeMap = { mp3: "audio/mpeg", wav: "audio/wav", flac: "audio/flac", pcm: "audio/L16" };
      return e.json(200, {
        object: "audio.speech",
        model: model,
        url: host.url,
        content_type: mimeMap[fmt] || "application/octet-stream",
        chars: text.length,
        bytes: bytes.length,
        expires: "7 天",
        billing: { cost: holdCost, currency: "CNY" },
      });
    } catch (err) {
      var code = "",
        msg = "";
      try {
        if (err && typeof err === "object") {
          code = String(err.code || "");
          msg = String(err.message || err);
        } else msg = String((err && err.message) || err);
      } catch (_) {
        msg = "tts_service_failed";
      }
      // 失败回退：退回预扣金额 + 回退密钥已用量
      try {
        if (holdCost > 0 && uid) {
          var wr = wallet(uid);
          var wb = Number(wr.get("balance")) || 0;
          wr.set("balance", Math.round((wb + holdCost) * 10000) / 10000);
          $app.save(wr);
          transaction(uid, "refund", holdCost, model, "调用失败退款");
        }
        if (keyRec && !keyRec._ipBlocked) {
          try {
            var usedNow = Number(keyRec.get("used_quota")) || 0;
            keyRec.set(
              "used_quota",
              Math.max(0, Math.round((usedNow - holdCost) * 10000) / 10000),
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
        if (keyRec && keyRec.id) logCall(uid, keyRec, model, 0, "failed", msg);
      } catch (_) {}
      if (code === "channel_not_configured")
        return e.json(503, {
          type: "error",
          error: { type: "channel_not_configured", message: msg },
          message: msg,
          fingerprint: "channel_not_configured",
        });
      if (code === "rh_insufficient_balance")
        return e.json(503, {
          type: "error",
          error: { type: "upstream_balance_exhausted", message: msg },
          message: msg,
          fingerprint: "upstream_balance_exhausted",
        });
      if (code === "tts_content_audit")
        return e.json(451, {
          type: "error",
          error: { type: "content_filtered", message: msg },
          message: msg,
          fingerprint: "content_filtered",
        });
      return e.json(502, {
        type: "error",
        error: { type: "tts_service_failed", message: msg || "豆芽语音合成服务暂时不可用" },
        message: msg || "豆芽语音合成服务暂时不可用",
        fingerprint: fp(code || msg),
      });
    }
  };
}

routerAdd("POST", "/v1/audio/speech", makeDouyaTts());
routerAdd("POST", "/api/douya/audio/speech", makeDouyaTts());
