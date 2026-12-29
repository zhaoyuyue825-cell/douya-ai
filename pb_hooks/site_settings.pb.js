/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/site_settings.pb.js — 站点可改配置（后台「系统设置」）
// 每个 router 回调自包含（Goja 不能跨回调引用顶层 helper）

onBootstrap(function (e) {
  e.next();
  try {
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("site_settings");
    } catch (_) {
      col = null;
    }
    if (!col) {
      col = new Collection({
        type: "base",
        name: "site_settings",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "key", type: "text", required: true, max: 80 },
          { name: "value", type: "text", max: 4000 },
          { name: "label", type: "text", max: 80 },
          { name: "note", type: "text", max: 300 },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_site_settings_key ON site_settings (key)"],
      });
      $app.save(col);
      col = $app.findCollectionByNameOrId("site_settings");
    }
    // 启动时从私密环境变量自动注入站点公用密钥（不把密钥硬编码进公开源码，重启不丢失）
    var __envSyncKeys = ["LEC_VIDEO_KEY", "LEC_CHAT_KEY", "OMNI_VIDEO_KEY"];
    for (var __si = 0; __si < __envSyncKeys.length; __si++) {
      var __sk = __envSyncKeys[__si];
      var __sv = "";
      try { __sv = String($os.getenv(__sk) || "").trim(); } catch (_) { __sv = ""; }
      if (!__sv) continue;
      try {
        var __srec = null;
        try { __srec = $app.findFirstRecordByData("site_settings", "key", __sk); } catch (_) { __srec = null; }
        if (!__srec) {
          __srec = new Record(col);
          __srec.set("key", __sk);
          __srec.set("value", __sv);
          $app.save(__srec);
        } else if (!String(__srec.get("value") || "").trim()) {
          __srec.set("value", __sv);
          $app.save(__srec);
        }
      } catch (_) {}
    }
  } catch (err) {
    try {
      $app.logger().error("site_settings bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// GET /api/admin/settings
routerAdd("GET", "/api/admin/settings", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function readDb(key) {
      try {
        var rec = $app.findFirstRecordByData("site_settings", "key", key);
        if (!rec) return null;
        return String(rec.get("value") == null ? "" : rec.get("value"));
      } catch (_) {
        return null;
      }
    }
    function readEnv(key) {
      try {
        var v = $os.getenv(key);
        if (v === null || v === undefined) return null;
        return String(v);
      } catch (_) {
        return null;
      }
    }
    function requireAdmin() {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      try {
        var db = readDb("ADMIN_PASSWORD");
        if (db !== null && String(db).length > 0) expected = String(db);
        else {
          var env = readEnv("ADMIN_PASSWORD");
          if (env !== null && String(env).length > 0) expected = String(env);
        }
      } catch (_) {}
      return String(pwd) === String(expected);
    }
    if (!requireAdmin()) return c.json(401, { error: "admin_required" });

    var catalog = [
      {
        key: "ADMIN_PASSWORD",
        label: "管理员密码",
        description: "登录管理后台使用的密码。改完后下次登录请用新密码。",
        secret: true,
        defaultValue: "",
        group: "安全",
        placeholder: "留空表示不修改",
        kind: "text",
      },
      {
        key: "RH_API_KEY",
        label: "默认 RH 上游 Key",
        description:
          "豆芽调用 RunningHub 媒体接口时使用的默认上游密钥（与密钥池里的「ZMN漫剧 Key」不同：这个是服务端统一调用用的）。",
        secret: true,
        defaultValue: "",
        group: "上游",
        placeholder: "从 RH 企业后台复制",
        kind: "text",
      },
      {
        key: "RH_LLM_API_KEY",
        label: "文本模型上游 Key",
        description: "调用文本大模型上游时优先使用；不填则回退到「默认 RH 上游 Key」。",
        secret: true,
        defaultValue: "",
        group: "上游",
        placeholder: "可与默认 RH Key 相同",
        kind: "text",
      },
      {
        key: "DOUYAAI_MEDIA_UPSTREAM_BASE_URL",
        label: "媒体上游地址",
        description: "图片/视频等媒体模型的上游 Base URL。",
        secret: false,
        defaultValue: "https://www.runninghub.ai",
        group: "上游",
        placeholder: "https://www.runninghub.ai",
        kind: "text",
      },
      {
        key: "DOUYAAI_TEXT_UPSTREAM_URL",
        label: "文本上游地址",
        description: "文本对话模型的完整上游接口地址。",
        secret: false,
        defaultValue: "https://llm.runninghub.cn/v1/chat/completions",
        group: "上游",
        placeholder: "https://llm.runninghub.cn/v1/chat/completions",
        kind: "text",
      },
      {
        key: "SITE_NAME",
        label: "站点名称",
        description: "后台展示用的站点名称，不影响接口。",
        secret: false,
        defaultValue: "豆芽AI",
        group: "站点",
        placeholder: "豆芽AI",
        kind: "text",
      },
      {
        key: "PAY_WECHAT_PAYEE",
        label: "微信收款人",
        description: "充值弹窗微信收款码下方显示的收款人称呼（如「微信-小张」）。",
        secret: false,
        defaultValue: "个人微信",
        group: "充值",
        placeholder: "个人微信",
        kind: "text",
      },
      {
        key: "PAY_ALIPAY_PAYEE",
        label: "支付宝收款人",
        description: "充值弹窗支付宝收款码下方显示的收款人称呼。",
        secret: false,
        defaultValue: "个人支付宝",
        group: "充值",
        placeholder: "个人支付宝",
        kind: "text",
      },
      {
        key: "PAY_NOTICE",
        label: "充值提示语",
        description: "充值弹窗里显示的操作提示，告诉用户付款后怎么提交。",
        secret: false,
        defaultValue:
          "扫码付款后，请填写转账单号或付款备注并提交，站长核对到账后为你充值，通常 1-10 分钟到账。",
        group: "充值",
        placeholder: "付款后填写转账单号提交",
        kind: "text",
      },
      {
        key: "ASSIGN_RH_KEY_ON_CREATE",
        label: "创建令牌时分配 ZMN 漫剧 Key",
        description:
          "开启后，用户创建豆芽令牌时会同时从 RH 密钥池分配一个专属 ZMN 漫剧 Key。关闭后只生成豆芽 Key。",
        secret: false,
        defaultValue: "1",
        group: "令牌",
        placeholder: "1 或 0",
        kind: "bool",
      },
      {
        key: "VIDEO_PREAUTH_CAPS",
        label: "视频预扣封顶表",
        description:
          "JSON，按模型 slug 设提交时预扣封顶：形如 slug 映射 perSec（元每秒）或 flat（元每次）。预扣取估价与封顶价较大值，结算照旧多退少补，防止批量提交后钱包扣不出补差。留空不启用。",
        secret: false,
        defaultValue: "",
        group: "计费",
        placeholder: '{"模型slug":{"flat":2.4}}',
        kind: "text",
      },
      {
        key: "IMAGE_SELL_TABLES",
        label: "生图分档售价表",
        description:
          "JSON，按模型 slug 设「质量|清晰度」分档每张售价（键小写，如 low|4k）。命中即按该价一口价结算不随上游浮动；该模型已进表但组合缺价时直接拒调用。未进表模型走默认定价。",
        secret: false,
        defaultValue: "",
        group: "计费",
        placeholder: '{"omni-gtimg25-sunburst":{"low|1k":0.1}}',
        kind: "text",
      },
      {
        key: "OMNI_B64_MODE",
        label: "参考图 Base64 实验模式",
        description:
          "填 passthrough：参考图补成 Data URL 原样透传上游（按模型卡文档口径，仅用于验证上游是否兑现；若报「not a stable http(s) URL」说明上游拒收，请清空本项）。留空=标准链路（上游文件转存 → 本站自托管兜底 → 匿名可达验证）。",
        secret: false,
        defaultValue: "",
        group: "实验",
        placeholder: "passthrough 或留空",
        kind: "text",
      },
      {
        key: "SELF_HOST_BASE_URL",
        label: "自托管直链前缀",
        description:
          "参考图自托管兜底的公网前缀，必须不带鉴权就能访问图片（线上正确值是站点域名加 /__pb，如 https://douyaai.apps.vibex.cn/__pb——裸域名返回的是前端网页，上游拉不到图）。留空则使用内置线上默认值。",
        secret: false,
        defaultValue: "",
        group: "实验",
        placeholder: "留空走内置默认",
        kind: "text",
      },
      {
        key: "APIGOTO_IMAGE_KEY",
        label: "GT 生图渠道密钥",
        description:
          "GT 生图专属渠道 Key（1a2.cn）。生效货号：omni-gtimg25-sunburst、omni-gtimg26-sunburst / omni-gtimg26-flare 与 ag-gtimg26-sunburst / ag-gtimg26-flare（共五款）——配置后这几款全部走该渠道出图，会员无需绑定全能 Key，账户有余额即可下单；留空则调用时明确报「渠道未配置」。注意令牌需在 1a2 后台对 gpt-image-2.5/2.6 系列模型授权（令牌分组不含这些模型时上游会报无可用渠道）。只显示预览，重新输入才会覆盖。",
        secret: true,
        defaultValue: "",
        group: "渠道密钥",
        placeholder: "留空表示不修改",
        kind: "text",
      },
      {
        key: "MINIMAX_API_KEY",
        label: "MiniMax 官方渠道密钥",
        description:
          "MiniMax 官方直连渠道 Key（国内官方站平台密钥）。生效货号：语言模型 mmx-m3 / mmx-m31-flash 与语音合成 mmx-tts-turbo——配置后这几款走官方直连出结果，会员无需绑定任何上游密钥；留空则调用时明确报「渠道未配置」。只显示预览，重新输入才会覆盖。",
        secret: true,
        defaultValue: "",
        group: "渠道密钥",
        placeholder: "留空表示不修改",
        kind: "text",
      },
      {
        key: "NEWAPI_TEXT_KEY",
        label: "1a2 文本渠道密钥",
        description:
          "1a2.cn 聚合平台文本渠道 Key（与上方生图渠道密钥相互独立，可填不同令牌）。生效货号：语言模型 dsx-v41-flash（DeepSeek V4.1 Flash）——配置后该货号走 1a2 直连出结果，会员无需绑定任何上游密钥；留空则调用时明确报「渠道未配置」。注意令牌需在 1a2 后台对 deepseek-v4.1-flash 模型授权（令牌分组不含该模型时上游会报无可用渠道）。只显示预览，重新输入才会覆盖。",
        secret: true,
        defaultValue: "",
        group: "渠道密钥",
        placeholder: "留空表示不修改",
        kind: "text",
      },
      {
        key: "LINGE_VIDEO_KEY",
        label: "视频专属渠道密钥",
        description:
          "视频专属渠道（NovaAPI 协议）Key。生效货号：lg- 前缀视频九款（Seedance 2.5 满血/官方不卡脸/特价/过人脸、Seedance 2.0 竖屏三档、万相 3.0 按条/官方渠道）——配置后全部走该渠道出片，会员无需绑定任何上游密钥，账户有余额即可下单；留空则调用时明确报「渠道未配置」。成片上游仅保留 24 小时，请及时下载。只显示预览，重新输入才会覆盖。",
        secret: true,
        defaultValue: "",
        group: "渠道密钥",
        placeholder: "留空表示不修改",
        kind: "text",
      },
      {
        key: "LEC_VIDEO_KEY",
        label: "新视频渠道密钥",
        description:
          "新渠道 Key。生效货号：全部 lec- 前缀视频货号（含 MAGI-2、Seedance 系列、Vidu Q4、MiniMax H3 特惠、万相 3.0 等）、lecapi 直连语言模型（gemini-4-neon / deepseek-v4.1-flash-kr / gpt-6.3-astra-kr / claude-opus-5-5 / claude-fable-5 / gemini-4-argon / gpt-6.1-sol），以及 lecapi 直连生图（lec-mw-midjourney-8-2 / lec-kr-image-2-6-flare）——配置后视频出片、语言对话与直连生图都走该渠道，会员无需绑定任何上游密钥，账户有余额即可下单；留空则调用时明确报「渠道未配置」。只显示预览，重新输入才会覆盖。",
        secret: true,
        defaultValue: "",
        group: "渠道密钥",
        placeholder: "留空表示不修改",
        kind: "text",
      },
      {
        key: "GENVI_VIDEO_KEY",
        label: "Genvi 视频渠道密钥",
        description:
          "Genvi（AI工作台）第三视频站点 Key。生效货号：gv- 前缀视频货号（当前 HappyWan 超720）——配置后走该站点出片，会员无需绑定任何上游密钥，账户有余额即可下单；调用消耗该站点账户点数（余额可在下方渠道状态查看）。留空则调用时明确报「渠道未配置」。只显示预览，重新输入才会覆盖。",
        secret: true,
        defaultValue: "",
        group: "渠道密钥",
        placeholder: "留空表示不修改",
        kind: "text",
      },
      {
        key: "HY_VIDEO_KEY",
        label: "HY 幻境视频渠道密钥",
        description:
          "HY（幻境工厂）第四视频站点 Key。生效货号：hy- 前缀视频货号（HappyWan 480p / 720p超分 / 原生720p）——这是全站公用钥匙，所有有余额的会员都能直接下单，无需各自绑定上游密钥。留空时自动使用内置公用钥匙（开箱即用，不必手填）；这里填了新值则优先生效，可用来随时换钥匙。只显示预览，重新输入才会覆盖。",
        secret: true,
        defaultValue: "",
        group: "渠道密钥",
        placeholder: "留空表示不修改",
        kind: "text",
      },
      {
        key: "FC_VIDEO_KEY",
        label: "A创作视频渠道密钥",
        description:
          "A创作（fanai.ljvideo.cn）第五视频站点 Key。生效货号：fc- 前缀视频货号（HappyWan 480p / 720p 按次）——这是全站公用钥匙，所有有余额的会员都能直接下单，无需各自绑定上游密钥。留空时自动使用内置公用钥匙（开箱即用，不必手填）；这里填了新值则优先生效，可用来随时换钥匙。调用消耗该站点账户积分（余额可在下方渠道状态查看，积分不足时下单会被上游拒单并自动退款）。只显示预览，重新输入才会覆盖。",
        secret: true,
        defaultValue: "",
        group: "渠道密钥",
        placeholder: "留空表示不修改",
        kind: "text",
      },
      {
        key: "HX_VIDEO_KEY",
        label: "慧心视频渠道密钥",
        description:
          "慧心（ailingg.store）第六视频站点 Key。生效货号：hx- 前缀视频货号（Seedance 2.6 冲量版）——这是全站公用钥匙，所有有余额的会员都能直接下单，无需各自绑定上游密钥。留空时自动使用内置公用钥匙（开箱即用，不必手填）；这里填了新值则优先生效，可用来随时换钥匙。调用消耗该站点账户积分（余额可在下方渠道状态查看，积分不足时下单会被上游拒单并自动退款）。只显示预览，重新输入才会覆盖。",
        secret: true,
        defaultValue: "",
        group: "渠道密钥",
        placeholder: "留空表示不修改",
        kind: "text",
      },
      {
        key: "MINIMAX_TTS_PRICE",
        label: "语音合成售价（元/千字符）",
        description:
          "货号 mmx-tts-turbo 的对外售价，单位：元/千字符（如 0.2 = 每千字符 0.2 元 = 200 元/百万字符）。单次保底 0.02 元，按会员折扣同倍率生效。改动即时生效。",
        secret: false,
        defaultValue: "0.2",
        group: "渠道密钥",
        placeholder: "默认 0.2 元/千字符",
        kind: "text",
      },
      // 2026-12-18 站长改令：YF 全能渠道从「会员绑钥制」改为全站共用钥匙（与四个视频渠道一致），
      // 重新开放站点级密钥栏位（新键名 OMNI_VIDEO_KEY；旧键名 OMNI_API_KEY 对应的旧钥匙已被 YF 平台停用，不再复用）。
      {
        key: "OMNI_VIDEO_KEY",
        label: "YF 全能渠道密钥",
        description:
          "YF（yf.token6688.com）全能渠道 Key。生效货号：omni- 系生图/视频货号（G-2.6 生图、Seedance 系列、MJ 生图等）与阿里云视频超分——这是全站公用钥匙，所有有余额的会员都能直接下单，无需各自绑定上游密钥（2026-12-18 起由会员绑钥制改为全站共用，站长指定）。留空时自动使用内置公用钥匙（开箱即用，不必手填）；这里填了新值则优先生效，可用来随时换钥匙。调用消耗该站点账户余额。只显示预览，重新输入才会覆盖。",
        secret: true,
        defaultValue: "",
        group: "渠道密钥",
        placeholder: "留空表示不修改",
        kind: "text",
      },
      {
        key: "SMS_ENABLED",
        label: "手机验证码登录",
        description:
          "开启后，前台登录框出现「验证码登录」页签；首次用手机号验证通过即自动注册。需先填齐下面 5 项参数。",
        secret: false,
        defaultValue: "0",
        group: "短信登录",
        kind: "bool",
      },
      {
        key: "SMS_SECRET_ID",
        label: "短信 SecretId",
        description: "云 API 密钥 ID（密钥管理页创建，只需短信全量权限 QcloudSMSFullAccess）。",
        secret: true,
        defaultValue: "",
        group: "短信登录",
        placeholder: "留空表示不修改",
        kind: "text",
      },
      {
        key: "SMS_SECRET_KEY",
        label: "短信 SecretKey",
        description: "云 API 密钥内容，只显示预览，重新输入才会覆盖。",
        secret: true,
        defaultValue: "",
        group: "短信登录",
        placeholder: "留空表示不修改",
        kind: "text",
      },
      {
        key: "SMS_SDK_APP_ID",
        label: "短信应用 SDKAppID",
        description: "短信应用页里的 SDKAppID（纯数字）。",
        secret: false,
        defaultValue: "",
        group: "短信登录",
        placeholder: "1400xxxxxx",
        kind: "text",
      },
      {
        key: "SMS_SIGN_NAME",
        label: "短信签名",
        description: "审核通过的短信签名原文（如 豆芽网络），需与备案/资质一致。",
        secret: false,
        defaultValue: "",
        group: "短信登录",
        placeholder: "审核通过的签名",
        kind: "text",
      },
      {
        key: "SMS_TEMPLATE_ID",
        label: "验证码模板 ID",
        description:
          "纯验证码类模板，内容需含 {1}验证码 {2}分钟有效期 两个参数（如：您的验证码是{1}，{2}分钟内有效）。",
        secret: false,
        defaultValue: "",
        group: "短信登录",
        placeholder: "26xxxxxx",
        kind: "text",
      },
      {
        key: "SMS_PHONE_DAILY_LIMIT",
        label: "单手机号日发送上限",
        description: "防短信被刷：同一手机号每天最多发送条数，默认 8。",
        secret: false,
        defaultValue: "8",
        group: "短信登录",
        placeholder: "8",
        kind: "text",
      },
      {
        key: "SMS_IP_DAILY_LIMIT",
        label: "单网络日发送上限",
        description: "防短信被刷：同一来源 IP 每天最多发送条数，默认 30。",
        secret: false,
        defaultValue: "30",
        group: "短信登录",
        placeholder: "30",
        kind: "text",
      },
    ];

    function resolve(item) {
      var dbVal = readDb(item.key);
      if (dbVal !== null && String(dbVal).length > 0) return { value: String(dbVal), source: "db" };
      if (dbVal !== null && String(dbVal).length === 0 && item.kind === "bool")
        return { value: "0", source: "db" };
      var envVal = readEnv(item.key);
      if (envVal !== null && String(envVal).length > 0)
        return { value: String(envVal), source: "env" };
      return {
        value: String(item.defaultValue == null ? "" : item.defaultValue),
        source: "default",
      };
    }
    function maskSecret(v) {
      var s = String(v || "");
      if (!s) return "";
      if (s.length <= 8) return s.substring(0, 2) + "***";
      return s.substring(0, 4) + "…" + s.substring(s.length - 4);
    }

    var items = [];
    for (var i = 0; i < catalog.length; i++) {
      var it = catalog[i];
      var resolved = resolve(it);
      var row = {
        key: it.key,
        label: it.label,
        description: it.description,
        group: it.group,
        secret: !!it.secret,
        kind: it.kind || "text",
        placeholder: it.placeholder || "",
        source: resolved.source,
        has_value: String(resolved.value || "").length > 0,
        default_value: it.secret ? "" : String(it.defaultValue == null ? "" : it.defaultValue),
      };
      if (it.secret) {
        row.value = "";
        row.preview = resolved.value ? maskSecret(resolved.value) : "";
      } else if (it.kind === "bool") {
        var bv = String(resolved.value || "").toLowerCase();
        row.value = bv === "1" || bv === "true" || bv === "yes" || bv === "on" ? "1" : "0";
        row.preview = "";
      } else {
        row.value = String(resolved.value || "");
        row.preview = "";
      }
      items.push(row);
    }
    return c.json(200, { ok: true, items: items });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "settings_list_failed", message: m, fingerprint: fp(m) });
  }
});

// POST /api/admin/settings  body: { values: { KEY: "..." }, clear: ["KEY"] }
routerAdd("POST", "/api/admin/settings", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function readDb(key) {
      try {
        var rec = $app.findFirstRecordByData("site_settings", "key", key);
        if (!rec) return null;
        return String(rec.get("value") == null ? "" : rec.get("value"));
      } catch (_) {
        return null;
      }
    }
    function readEnv(key) {
      try {
        var v = $os.getenv(key);
        if (v === null || v === undefined) return null;
        return String(v);
      } catch (_) {
        return null;
      }
    }
    function requireAdmin() {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      try {
        var db = readDb("ADMIN_PASSWORD");
        if (db !== null && String(db).length > 0) expected = String(db);
        else {
          var env = readEnv("ADMIN_PASSWORD");
          if (env !== null && String(env).length > 0) expected = String(env);
        }
      } catch (_) {}
      return String(pwd) === String(expected);
    }
    if (!requireAdmin()) return c.json(401, { error: "admin_required" });

    var body = c.requestInfo().body || {};
    var values = body.values || body.settings || {};
    var clearList = body.clear || [];
    if (!values || typeof values !== "object") values = {};
    if (!Array.isArray(clearList)) clearList = [];

    var catalog = [
      {
        key: "ADMIN_PASSWORD",
        label: "管理员密码",
        description: "登录管理后台使用的密码。",
        secret: true,
        kind: "text",
      },
      { key: "RH_API_KEY", label: "默认 RH 上游 Key", description: "", secret: true, kind: "text" },
      {
        key: "RH_LLM_API_KEY",
        label: "文本模型上游 Key",
        description: "",
        secret: true,
        kind: "text",
      },
      {
        key: "DOUYAAI_MEDIA_UPSTREAM_BASE_URL",
        label: "媒体上游地址",
        description: "",
        secret: false,
        kind: "text",
      },
      {
        key: "DOUYAAI_TEXT_UPSTREAM_URL",
        label: "文本上游地址",
        description: "",
        secret: false,
        kind: "text",
      },
      { key: "SITE_NAME", label: "站点名称", description: "", secret: false, kind: "text" },
      {
        key: "PAY_WECHAT_PAYEE",
        label: "微信收款人",
        description: "",
        secret: false,
        kind: "text",
      },
      {
        key: "PAY_ALIPAY_PAYEE",
        label: "支付宝收款人",
        description: "",
        secret: false,
        kind: "text",
      },
      { key: "PAY_NOTICE", label: "充值提示语", description: "", secret: false, kind: "text" },
      {
        key: "ASSIGN_RH_KEY_ON_CREATE",
        label: "创建令牌时分配 ZMN 漫剧 Key",
        description: "",
        secret: false,
        kind: "bool",
      },
      {
        key: "VIDEO_PREAUTH_CAPS",
        label: "视频预扣封顶表",
        description:
          "JSON，按模型 slug 设提交时预扣封顶：形如 slug 映射 perSec（元每秒）或 flat（元每次）。预扣取估价与封顶价较大值，结算照旧多退少补，防止批量提交后钱包扣不出补差。留空不启用。",
        secret: false,
        kind: "text",
      },
      {
        key: "IMAGE_SELL_TABLES",
        label: "生图分档售价表",
        description:
          "JSON，按模型 slug 设「质量|清晰度」分档每张售价（键小写，如 low|4k）。命中即按该价一口价结算不随上游浮动；该模型已进表但组合缺价时直接拒调用。未进表模型走默认定价。",
        secret: false,
        kind: "text",
      },
      {
        key: "OMNI_B64_MODE",
        label: "参考图 Base64 实验模式",
        description: "",
        secret: false,
        kind: "text",
      },
      {
        key: "SELF_HOST_BASE_URL",
        label: "自托管直链前缀",
        description: "",
        secret: false,
        kind: "text",
      },
      {
        key: "APIGOTO_IMAGE_KEY",
        label: "GT 生图渠道密钥",
        description: "",
        secret: true,
        kind: "text",
      },
      {
        key: "MINIMAX_API_KEY",
        label: "MiniMax 官方渠道密钥",
        description: "",
        secret: true,
        kind: "text",
      },
      {
        key: "NEWAPI_TEXT_KEY",
        label: "1a2 文本渠道密钥",
        description: "",
        secret: true,
        kind: "text",
      },
      {
        key: "LINGE_VIDEO_KEY",
        label: "视频专属渠道密钥",
        description: "",
        secret: true,
        kind: "text",
      },
      {
        key: "LEC_VIDEO_KEY",
        label: "新视频渠道密钥",
        description: "",
        secret: true,
        kind: "text",
      },
      {
        key: "GENVI_VIDEO_KEY",
        label: "Genvi 视频渠道密钥",
        description: "",
        secret: true,
        kind: "text",
      },
      {
        key: "HY_VIDEO_KEY",
        label: "HY 幻境视频渠道密钥",
        description: "",
        secret: true,
        kind: "text",
      },
      {
        key: "FC_VIDEO_KEY",
        label: "A创作视频渠道密钥",
        description: "",
        secret: true,
        kind: "text",
      },
      {
        key: "HX_VIDEO_KEY",
        label: "慧心视频渠道密钥",
        description: "",
        secret: true,
        kind: "text",
      },
      {
        key: "MINIMAX_TTS_PRICE",
        label: "语音合成售价（元/千字符）",
        description: "",
        secret: false,
        kind: "text",
      },
      // 2026-12-18：YF 全能渠道重新开放站点级密钥（全站共用，站长指定），旧 OMNI_API_KEY 不再复用。
      {
        key: "OMNI_VIDEO_KEY",
        label: "YF 全能渠道密钥",
        description: "",
        secret: true,
        kind: "text",
      },
    ];
    var allowed = {};
    for (var i = 0; i < catalog.length; i++) allowed[catalog[i].key] = catalog[i];

    var col = null;
    try {
      col = $app.findCollectionByNameOrId("site_settings");
    } catch (_) {
      col = null;
    }
    if (!col)
      return c.json(500, {
        error: "collection_missing",
        message: "配置表尚未初始化，请重启后端后再试",
      });

    var updated = [];
    var cleared = [];
    var skipped = [];

    for (var ci = 0; ci < clearList.length; ci++) {
      var ck = String(clearList[ci] || "");
      if (!allowed[ck]) {
        skipped.push(ck);
        continue;
      }
      var crec = null;
      try {
        crec = $app.findFirstRecordByData("site_settings", "key", ck);
      } catch (_) {
        crec = null;
      }
      if (crec) {
        $app.delete(crec);
        cleared.push(ck);
      }
    }

    var keys = Object.keys(values);
    for (var ki = 0; ki < keys.length; ki++) {
      var k = String(keys[ki] || "");
      var meta = allowed[k];
      if (!meta) {
        skipped.push(k);
        continue;
      }
      var raw = values[k];
      if (raw === undefined || raw === null) {
        skipped.push(k);
        continue;
      }
      var v = String(raw);

      if (meta.secret && v.length === 0) {
        skipped.push(k);
        continue;
      }

      if (meta.kind === "bool") {
        var bl = v.toLowerCase();
        v = bl === "1" || bl === "true" || bl === "yes" || bl === "on" ? "1" : "0";
      }

      if (k === "ADMIN_PASSWORD" && v.length > 0 && v.length < 6) {
        return c.json(400, { error: "invalid_password", message: "管理员密码至少 6 位" });
      }

      var rec = null;
      try {
        rec = $app.findFirstRecordByData("site_settings", "key", k);
      } catch (_) {
        rec = null;
      }
      if (!rec) {
        rec = new Record(col);
        rec.set("key", k);
      }
      rec.set("value", v);
      rec.set("label", meta.label || k);
      rec.set("note", meta.description || "");
      $app.save(rec);
      updated.push(k);
    }

    return c.json(200, { ok: true, updated: updated, cleared: cleared, skipped: skipped });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "settings_save_failed", message: m, fingerprint: fp(m) });
  }
});

// GET /api/admin/channel-status — GT 生图渠道（apigoto）账户状态实时查询。
// 只做代理透传：渠道 Key 留在服务端，不回显任何密钥内容；渠道不可达时
// 仍返回 200 + alive:false + error（状态查询失败不该阻塞设置页）。
routerAdd("GET", "/api/admin/channel-status", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function readDb(key) {
      try {
        var rec = $app.findFirstRecordByData("site_settings", "key", key);
        if (!rec) return null;
        return String(rec.get("value") == null ? "" : rec.get("value"));
      } catch (_) {
        return null;
      }
    }
    function readEnv(key) {
      try {
        var v = $os.getenv(key);
        if (v === null || v === undefined) return null;
        return String(v);
      } catch (_) {
        return null;
      }
    }
    function requireAdmin() {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      try {
        var db = readDb("ADMIN_PASSWORD");
        if (db !== null && String(db).length > 0) expected = String(db);
        else {
          var env = readEnv("ADMIN_PASSWORD");
          if (env !== null && String(env).length > 0) expected = String(env);
        }
      } catch (_) {}
      return String(pwd) === String(expected);
    }
    if (!requireAdmin()) return c.json(401, { error: "admin_required" });

    // 1a2.cn（new-api 网关）无旧渠道的 /v1/usage 合同，以 /v1/models 探活——
    // 200 且能列出模型即密钥可用；余额/用量需到 1a2 站内查看。
    // 生图密钥与文本密钥分属不同令牌/分组，各自独立探活：顶层字段=生图渠道（兼容现有前端），
    // text 字段=文本渠道（dsx- 货号）。
    function probe1a2(chKey) {
      if (!chKey) return { configured: false, alive: false };
      var res = null;
      try {
        res = $http.send({
          url: "https://1a2.cn/v1/models",
          method: "GET",
          headers: { Authorization: "Bearer " + chKey },
          timeout: 20,
        });
      } catch (e1) {
        return { configured: true, alive: false, error: "渠道查询请求失败（网络或上游暂时不可达）" };
      }
      // 本 fork 的 $http.send 响应字段是 statusCode/raw（不是标准 code/string），与 api_v1 同口径。
      if (!res || res.statusCode !== 200) {
        return {
          configured: true,
          alive: false,
          error: "渠道返回 HTTP " + String(res ? res.statusCode : "?") + "（401=密钥无效）",
        };
      }
      var j = null;
      try {
        j = JSON.parse(String(res.raw || ""));
      } catch (e2) {}
      if (!j || !Array.isArray(j.data))
        return { configured: true, alive: false, error: "渠道返回无法解析" };
      var ids = [];
      for (var mi = 0; mi < j.data.length && ids.length < 8; mi++) {
        try { ids.push(String(j.data[mi].id || "")); } catch (_) {}
      }
      return {
        configured: true,
        alive: true,
        is_active: true,
        mode: "1a2",
        unit: "",
        remaining: null,
        models_total: j.data.length,
        models_sample: ids,
        plan_name: "密钥可用（用量请到上游站内查看）",
      };
    }
    // NovaAPI 同族视频渠道探活：以 /v1/models 200 判密钥可用（lecapi lec- 系列）。
    // 2026-11-25：lg-（林哥站点）系列全部下架，其密钥探活随之移除；历史 nova 任务的
    // 结果轮询不受影响（执行侧仍按任务记录里的站点寻址）。
    function probeNova(keyName, baseUrlN, builtinN) {
      var chN = String(readDb(keyName) || "").trim();
      // 后台留空时回退到内置公用钥匙再探活，避免渠道明明可用却显示「未配置」
      if (!chN) chN = String(builtinN || "").trim();
      if (!chN) return { configured: false, alive: false };
      var resN = null;
      try {
        resN = $http.send({
          url: baseUrlN + "/v1/models",
          method: "GET",
          headers: { Authorization: "Bearer " + chN },
          timeout: 20,
        });
      } catch (eN) {
        return { configured: true, alive: false, error: "渠道查询请求失败（网络或上游暂时不可达）" };
      }
      if (!resN || resN.statusCode !== 200) {
        return {
          configured: true,
          alive: false,
          error: "渠道返回 HTTP " + String(resN ? resN.statusCode : "?") + "（401=密钥无效）",
        };
      }
      var jN = null;
      try {
        jN = JSON.parse(String(resN.raw || ""));
      } catch (eN2) {}
      var totalN = jN && Array.isArray(jN.data) ? jN.data.length : null;
      return {
        configured: true,
        alive: true,
        is_active: true,
        mode: "nova",
        remaining: null,
        models_total: totalN,
        plan_name: "密钥可用（用量请到上游站内查看）",
      };
    }
    // genvi（AI工作台）第三视频站点探活（gv- 货号，2026年12月接入）：GET /balance 一次调用
    // 既验密钥有效性、又把该站点账户点数余额/冻结数透传给后台「渠道状态」。
    function probeGenvi(keyNameG) {
      var chG = String(readDb(keyNameG) || "").trim();
      if (!chG) return { configured: false, alive: false };
      var resG = null;
      try {
        resG = $http.send({
          url: "https://genvi.cn/api/open/v1/balance",
          method: "GET",
          headers: { "X-API-Key": chG },
          timeout: 20,
        });
      } catch (eG) {
        return { configured: true, alive: false, error: "渠道查询请求失败（网络或上游暂时不可达）" };
      }
      if (!resG || resG.statusCode !== 200) {
        return {
          configured: true,
          alive: false,
          error: "渠道返回 HTTP " + String(resG ? resG.statusCode : "?") + "（401=密钥无效）",
        };
      }
      var jG = null;
      try { jG = JSON.parse(String(resG.raw || "")); } catch (eG2) {}
      return {
        configured: true,
        alive: true,
        is_active: true,
        mode: "genvi",
        remaining: jG && jG.balance != null ? Number(jG.balance) : null,
        frozen: jG && jG.frozen != null ? Number(jG.frozen) : null,
        plan_name: "密钥可用（余额单位：该站点账户点数）",
      };
    }
    // A创作（fanai.ljvideo.cn）第五视频站点探活（fc- 货号，2026年12月接入）：GET /balance 一次调用
    // 既验密钥有效性、又把该站点账户积分余额/冻结数透传给后台「渠道状态」。
    // 与 genvi 探针同族（X-API-Key 鉴权、{code,message,data} 信封），但余额在 data 里、
    // 且后台留空时回退内置公用钥匙再探（站长指定为全站公用钥匙）。
    function probeFc(keyNameF) {
      var chF = String(readDb(keyNameF) || "").trim();
      if (!chF) chF = "ak_202e3166cc1997520c4943dc0471b3add44f7617ae32b1f0";
      if (!chF) return { configured: false, alive: false };
      var resF = null;
      try {
        resF = $http.send({
          url: "https://fanai.ljvideo.cn/api/open/v1/balance",
          method: "GET",
          headers: { "X-API-Key": chF },
          timeout: 20,
        });
      } catch (eF) {
        return { configured: true, alive: false, error: "渠道查询请求失败（网络或上游暂时不可达）" };
      }
      if (!resF || resF.statusCode !== 200) {
        return {
          configured: true,
          alive: false,
          error: "渠道返回 HTTP " + String(resF ? resF.statusCode : "?") + "（401/403=密钥无效或无权限）",
        };
      }
      var jF = null;
      try { jF = JSON.parse(String(resF.raw || "")); } catch (eF2) {}
      var balF = jF && jF.data && jF.data.balance != null ? Number(jF.data.balance) : jF && jF.balance != null ? Number(jF.balance) : null;
      var frzF = jF && jF.data && jF.data.frozen != null ? Number(jF.data.frozen) : jF && jF.frozen != null ? Number(jF.frozen) : null;
      var okF = !jF || jF.code == null || Number(jF.code) === 200;
      return {
        configured: true,
        alive: okF,
        is_active: okF,
        mode: "fc",
        remaining: balF,
        frozen: frzF,
        plan_name: balF != null && balF <= 0 ? "密钥可用，但该站点账户积分为 0——请先去上游站内充值，否则下单会被拒单退款" : "密钥可用（余额单位：该站点账户积分）",
        error: okF ? "" : String(jF && jF.message ? jF.message : "上游返回异常"),
      };
    }
    // 慧心（ailingg.store）第六视频站点探活（hx- 货号，2026年12月接入）：GET /balance 一次调用
    // 既验密钥有效性、又把该站点账户积分余额透传给后台「渠道状态」。Bearer 鉴权、{code,message,data} 信封，
    // 余额在 data.points_balance；后台留空时回退内置公用钥匙再探（站长指定为全站公用钥匙）。
    function probeHx(keyNameH) {
      var chH = String(readDb(keyNameH) || "").trim();
      if (!chH) chH = "ak_x4ztcAFWbgaflOxMvOQ76FbWLA6RMAwy";
      if (!chH) return { configured: false, alive: false };
      var resH = null;
      try {
        resH = $http.send({
          url: "https://ailingg.store/api/v1/balance",
          method: "GET",
          headers: { Authorization: "Bearer " + chH },
          timeout: 20,
        });
      } catch (eH) {
        return { configured: true, alive: false, error: "渠道查询请求失败（网络或上游暂时不可达）" };
      }
      if (!resH || resH.statusCode !== 200) {
        return {
          configured: true,
          alive: false,
          error: "渠道返回 HTTP " + String(resH ? resH.statusCode : "?") + "（401=密钥无效）",
        };
      }
      var jH = null;
      try { jH = JSON.parse(String(resH.raw || "")); } catch (eH2) {}
      var balH = jH && jH.data && jH.data.points_balance != null ? Number(jH.data.points_balance) : null;
      var okH = !jH || jH.code == null || Number(jH.code) === 200;
      return {
        configured: true,
        alive: okH,
        is_active: okH,
        mode: "hx",
        remaining: balH,
        plan_name: balH != null && balH <= 0 ? "密钥可用，但该站点账户积分为 0——请先去上游站内充值，否则下单会被拒单退款" : "密钥可用（余额单位：该站点账户积分）",
        error: okH ? "" : String(jH && jH.message ? jH.message : "上游返回异常"),
      };
    }
    // YF 全能渠道探活（2026-12-18 全站共用钥匙改造）：/v1/models 200 即密钥可用。
    // YF 不公开余额接口，状态卡不显示余额；401 = 钥匙无效或已被平台停用（旧钥匙即此情形）。
    function probeOmni(keyNameO) {
      var chO = String(readDb(keyNameO) || "").trim();
      if (!chO) chO = "sk-omni-93ca3c08eb9b38fe5b1b6197c8b3e2e656fde973de04a2f339f5a724fab4c4641aa0";
      if (!chO) return { configured: false, alive: false, mode: "omni" };
      var resO = null;
      try {
        resO = $http.send({
          url: "https://yf.token6688.com/v1/models",
          method: "GET",
          headers: { Authorization: "Bearer " + chO },
          timeout: 20,
        });
      } catch (eO) {
        return { configured: true, alive: false, mode: "omni", error: "渠道查询请求失败（网络或上游暂时不可达）" };
      }
      if (!resO || resO.statusCode !== 200) {
        return {
          configured: true,
          alive: false,
          mode: "omni",
          error:
            resO && resO.statusCode === 401
              ? "密钥无效或已被 YF 平台停用——请到 YFAI 控制台重新生成后更新"
              : "渠道返回 HTTP " + String(resO ? resO.statusCode : "?") + "（401/403=密钥无效或无权限）",
        };
      }
      var jO = null;
      try { jO = JSON.parse(String(resO.raw || "")); } catch (eO2) {}
      var cntO = jO && Array.isArray(jO.data) ? jO.data.length : null;
      // 余额（2026-12-18 实测：YF 账户接口在 /v1/skills/balance，balance 为 "$x.xxx" 字符串，
      // 另带 credits 口径（per_usd 7.2）；状态卡显示美元口径，与 YFAI 控制台一致）。
      var balO = null,
        frzO = null;
      try {
        var resOB = $http.send({
          url: "https://yf.token6688.com/v1/skills/balance",
          method: "GET",
          headers: { Authorization: "Bearer " + chO },
          timeout: 15,
        });
        if (resOB && resOB.statusCode === 200) {
          var jOB = null;
          try { jOB = JSON.parse(String(resOB.raw || "")); } catch (eOB) {}
          if (jOB) {
            var rawOB = jOB.balance != null ? jOB.balance : jOB.available_balance;
            if (rawOB != null) {
              var numOB = Number(String(rawOB).replace(/[^0-9.\-]/g, ""));
              if (!isNaN(numOB)) balO = numOB;
            }
            if (jOB.credits && jOB.credits.frozen != null) frzO = Number(jOB.credits.frozen);
          }
        }
      } catch (eOB2) {}
      var planO = "密钥可用（YF 全能渠道）";
      if (cntO != null) planO = "密钥可用，已授权 " + String(cntO) + " 个上游模型";
      if (balO != null) {
        planO =
          balO <= 0
            ? "密钥可用，但该站点账户余额为 0——请先去 YFAI 控制台充值，否则下单会被拒单退款"
            : planO + "；账户余额 " + balO.toFixed(2) + " 美元";
      }
      return {
        configured: true,
        alive: true,
        is_active: true,
        mode: "omni",
        models_total: cntO,
        remaining: balO,
        frozen: frzO,
        plan_name: planO,
        error: "",
      };
    }
    var imgSt = probe1a2(String(readDb("APIGOTO_IMAGE_KEY") || "").trim());
    var txtSt = probe1a2(String(readDb("NEWAPI_TEXT_KEY") || "").trim());
    var out = { ok: true };
    for (var ki in imgSt) out[ki] = imgSt[ki];
    out.text = txtSt;
    out.lec = probeNova("LEC_VIDEO_KEY", "https://api.lecapi.net");
    out.genvi = probeGenvi("GENVI_VIDEO_KEY");
    // HY 幻境站点为 NovaAPI 同族部署，/v1/models 200 即密钥可用（hy- 系列 2026年12月接入，密钥字段本次补登记）。
    out.hy = probeNova("HY_VIDEO_KEY", "https://go.huanjuegongjiang.xyz", "sk-QyKR1UmLhiwBgITuPTrKkx3KLCfFugIaCW7j4dATpcT2gfEP");
    // A创作站点与 genvi 同族开放接口（X-API-Key + /balance），余额直接透传后台。
    out.fc = probeFc("FC_VIDEO_KEY");
    // 慧心站点（2026-12-20 接入）：Bearer + /balance，积分余额直接透传后台。
    out.hx = probeHx("HX_VIDEO_KEY");
    // YF 全能渠道（2026-12-18 全站共用钥匙）：/v1/models 探活，不显示余额（YF 不公开）。
    out.omni = probeOmni("OMNI_VIDEO_KEY");
    return c.json(200, out);
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "channel_status_failed", message: m, fingerprint: fp(m) });
  }
});
