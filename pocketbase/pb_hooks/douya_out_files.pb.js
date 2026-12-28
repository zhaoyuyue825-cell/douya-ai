// 生图成品自托管存储（apigoto 专属渠道同步返回 b64_json 的落地处）。
// 背景：该渠道提交即出图、只回 Base64 不带图片链接，为满足「会员侧返回图片直链」
// 的既有契约，服务端把 Base64 解码后存进本集合，用 /api/files 公开直链返回。
// 注意：image 字段刻意不 protected——文件按 URL 公开可读（随机文件名）；
// 记录 API（list/view/...）全关，任何外部请求不能枚举或删改，只有服务端能读写。
// 保留 7 天（懒清理在写入时顺带执行，每次最多删 100 条过期记录）。
onBootstrap(function (e) {
  e.next();
  try {
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("douya_out_files");
    } catch (_) {
      col = null;
    }
    if (!col) {
      col = new Collection({
        type: "base",
        name: "douya_out_files",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: "image",
            type: "file",
            required: true,
            maxSelect: 1,
            maxSize: 26 * 1024 * 1024,
            protected: false,
          },
          { name: "src", type: "text", max: 60 },
          { name: "uid", type: "text", max: 40 },
          { name: "sec", type: "number" },
          { name: "created", type: "autodate", onCreate: true },
        ],
      });
      $app.save(col);
      try {
        $app.logger().info("douya_out_files bootstrap: collection created");
      } catch (_) {}
    }
  } catch (err) {
    try {
      $app.logger().error(
        "douya_out_files bootstrap: " + String((err && err.message) || err)
      );
    } catch (_) {}
  }
});
