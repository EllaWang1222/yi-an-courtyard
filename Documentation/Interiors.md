# 易安小院 · 五处室内

[图册](../Renders/Interiors/index.html)　[模型清单](Interiors.csv)　[网格检查](interior_check.json)

在 Blender 5.3.1 中打开 `Blender/YiAn_Courtyard_Interiors.blend`。默认总览保留屋顶。展开 YiAn_Interiors 选择一件家具，按小键盘句点聚焦，在材质预览或渲染模式查看。每个房间的 Interaction 子集合默认隐藏，开启显示可查看线框代理，target 与 interaction 两个属性相互指向。移动模型后请同步其独立代理。

|房间|可见网格|交互代理|构图|
|---|---:|---:|---|
|Wine_Tea_Room|62|37|正厅沿门中轴设置一张 3.88 × 1.04 米长案，左酒右茶，三前两侧共五凳，右酒柜、后山水屏。|
|Study_Room|99|88|面向西侧入口，案后设坐具，一侧置书架及卷册，另一侧低柜与香几。|
|Bedroom|64|33|中后部设床帐，左妆台、右衣架及衣柜，前部为诗案与针线。|
|Music_Collection_Room|76|69|琴案与笙箫架、铜鼎和碑帖分区，沿用三组固定架。|
|Poetry_Pavilion|18|10|后院西南开放亭，一案两凳。Pavilion_Poetry_Book 的字形随书移动。|

## 工作记录

通过 Blender MCP 的 get_addon_status、get_scene_info、execute_blender_code 检查并操作现场工程。初始场景 YiAn_Courtyard_Water_Garden 无当前保存路径，磁盘文件与现场副本分别备份到 Blender/Interior_Stages/00_disk.blend 和 00_live.blend。01 至 05 是分阶段快照，最终修正以完整工程为准。建模、材质、灯具、交互代理和保存由 MCP 执行。Cycles 后台渲染使用临时检查机位，未更换原工程相机。图册每室四图，实景取自原建筑，整体、正面及细节采用去遮挡展示。屏风图案已内嵌，书法为网格。

已读取项目 .agents/skills 中全部 14 份 SKILL.md。blender-core、blender-scene-setup、blender-environment-kits 用于现场备份、坐标与模块。blender-hardsurface-modeling、blender-geometry-nodes 用于家具边缘和屏风铜钉实例。blender-pbr-materials、blender-texturing 用于木纹、釉面、铜器、丝绸与山水画。blender-lighting-lookdev、blender-time-of-day、blender-rendering 用于原日照、局部暖光及预览。blender-game-optimization、blender-asset-qa 用于面数、交互代理及场景比对。blender-sculpting 和 blender-export-pipelines 仅评估适用性，保留程序化褶皱和分件，未做体素重构和引擎导出。

## 检查范围

- 最终场景 3,291 个对象。对比现场备份 2,722 个原对象，名称、世界矩阵、渲染隐藏状态、网格顶点与面索引、材质分配、相机焦距与正交尺度均未发现变化。新增 319 个可见网格、237 个交互代理、13 个局部光源。
- 新增可见网格共 574,826 个基础三角面，未计修改器和实例。Blender 网格有效性、材质槽与代理目标检查通过。以基础网格 BVH 检查独立陈设对柱架、墙窗、栏杆等的相交情况，未发现交叉。不含地板、基座、屋面、内置架、字形子件及修改器。家具内部榫接、器具嵌套与织物搭接保留。检查不保证所有微小接触、法线和物理碰撞均已验证。
- 以 2 厘米网格、52 厘米宽度及 1.76 米高度估算家具间入口连通范围，闺阁前案左移后可绕至床后。亭内仅按入口侧接近案面设计。此项使用家具包围盒和室内可用边界，未运行游戏角色控制器，未实现拾取、翻页、碰撞响应或导航网格。原有固定书架位置保留。原后院西南亭隔墙遮挡低位湖景，池中舟亭保持原状。
- 宋风生活场景为艺术化设计。书页排入《如梦令》，金石文字作陈列示意，琴谱采用图形化纹样。未做文物级考证或可演奏谱本复刻。
