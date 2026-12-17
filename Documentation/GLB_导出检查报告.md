# GLB 导出检查

导出源为 Blender/YiAn_Courtyard_Refined_Named_v2.blend。Blender MCP 实时窗口另有较早的未保存场景，含 3,291 个对象和 0 个已登记 ID。导出与比对采用加载磁盘 v2 的独立 Blender 进程。

| 检查项 | 结果 |
|---|---:|
| GLB 字节 | 243,245,612 |
| GLB 含 ID 节点 | 7,917 |
| 有形资产及部件 | 7,889 |
| GLB 总节点 | 7,917 |
| 材质 | 117 |
| 内嵌源图像 | 1 |
| 实例累计三角面 | 38,977,966 |
| 缺失导出对象 | 0 |
| 缺失交互 ID | 0 |
| 按对象的三角面数量差异 | 0 |

可见资产和部件全量导出。隐藏触发和碰撞代理继续保存在原工程，网页走行数据由独立的 rooms.json 提供。两盏 Blender Area 灯在 GLB 中保留节点身份，浏览器以环境光提供补光。导出时求值细分、倒角、实体化及几何节点，在 GLB 中保留模型外形与对象边界。自定义属性写入 extras，验证了 ID、角色、房间、中文名、交互候选和组合根 ID。

Web_Export.log 记录 Blender 原始导出，Web_Export_Check.json 记录成品结构回读。未压缩完整 GLB 从 Exports 交付，源工程 SHA-256 为 `C99BF0D9805A7D452AD5E8A1A384D120C986B3FD7EC568260D717E856A0905A9`。

## 重复导出

在项目根目录用 Blender CLI 依次对源文件执行 Scripts/audit_web_scene.py、Scripts/export_web_scene.py 和 Scripts/web_scene_data.py。场景数据生成后以系统 Python 运行 Scripts/write_glb_color_fallback.py 和 Scripts/check_web_glb.py。房间、交互和材质数据由现有资产编号关联。

