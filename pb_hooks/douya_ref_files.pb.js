// 参考图自托管存储（生图 Base64 转存的兜底通道）。
// 背景：YF /v1/files 上传偶发「201 但无 url」（官方定义为上游存储失败），
// 重传仍失败时改存本站 PocketBase 文件目录，用 /api/files 公开直链喂给上游。
// 注意：image 字段刻意不 protected——文件按 URL 公开可读（随机文件名，仅存 24 小时）；
// 记录 API（list/view/...）全关，任何外部请求不能枚举或删改，只有服务端能读写。
onBootstrap(function (e) {
  e.next();
  try {
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("douya_ref_files");
    } catch (_) {
      col = null;
    }
    if (!col) {
      col = new Collection({
        type: "base",
        name: "douya_ref_files",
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
        $app.logger().info("douya_ref_files bootstrap: collection created");
      } catch (_) {}
    }
  } catch (err) {
    try {
      $app.logger().error(
        "douya_ref_files bootstrap: " + String((err && err.message) || err)
      );
    } catch (_) {}
  }
});
