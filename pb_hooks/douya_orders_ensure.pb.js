// 启动自愈：确保 douya_membership_orders 集合存在。
// 背景：部分发布实例的数据库缺少该集合，导致会员购买/激活事务内写订单时
// 报 "sql: no rows in result set" 并整体回滚。这里在每次启动时检查，
// 缺表则按与本地一致的 schema 补建（规则全关，仅服务端读写）。
onBootstrap(function (e) {
  e.next();
  try {
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("douya_membership_orders");
    } catch (_) {
      col = null;
    }
    if (!col) {
      col = new Collection({
        type: "base",
        name: "douya_membership_orders",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "rh_user_id", type: "text", required: true, max: 80 },
          { name: "tier", type: "text", required: true, max: 20 },
          { name: "tier_name", type: "text", required: true, max: 30 },
          { name: "amount", type: "number", required: true },
          { name: "status", type: "text", required: true, max: 20 },
          { name: "registration_code", type: "text", required: true, max: 120 },
          { name: "license_id", type: "text", required: true, max: 80 },
          { name: "transaction_id", type: "text", max: 80 },
          { name: "activated_at", type: "date" },
          { name: "expires_at", type: "date" },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
      });
      $app.save(col);
      try {
        $app.logger().info("douya_membership_orders bootstrap: collection created");
      } catch (_) {}
    }
  } catch (err) {
    try {
      $app.logger().error("douya_membership_orders bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});
