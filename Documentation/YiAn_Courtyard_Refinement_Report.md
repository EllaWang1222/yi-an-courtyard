# 易安小院 · 模型精修与资产登记 v2

2026 年 12 月 14 日　｜　Blender 5.3.1

## 使用的版本

Blender MCP 读取到的实时场景未保存，含 3,291 个对象，缺少截图对应的独立荷莲。实时场景保持原样，未合并其中的未保存编辑。采用与截图及上次交付一致的 Blender/YiAn_Courtyard_Refined.blend。修改前复制为 Blender/Interior_Stages/10_disk.blend，原件与备份的 SHA-256 相同。

`541538D328B6EB420AB8C59DBE32CF1992398456F2DB47784BBE7CF05C99EF53`

实时扫描见 live_before_v2.json，磁盘原件扫描见 v2_source.json。扫描包含集合、旧名、父级、变换、材质、数据块及使用数和实例方式。已读取项目所列十份技能说明，以 blender-core 为入口。沿用场景设置和环境分组，以硬表面建模、PBR 与纹理流程处理乐器。几何节点、雕刻、照明与渲染按需评估，仅在独立预览中调整取景，未给原场景追加节点或重设灯光。

## 局部修复

船体 boat_01 与三株荷莲相交。移除舱内 Lotus_066、Lotus_068，单用户 Lotus_067 仅裁去伸入船体的部分，余下命名为 lotus_78。其余 181 株保持原网格。重开成品后，以世界空间计算修改器求值后的船体与全部 182 株荷莲，BVH 相交结果为空。船体及其材质、岸线、水面均未改动。

|原对象|登记名|结构处理|
|---|---|---|
|Guqin|guqin_01|玉玲珑式收腰双弧、弧面深棕木胎、首尾承弦结构、七弦与十三徽|
|Di、Dizi|dizi_01、dizi_02|保留竖架展示，横吹侧孔、膜孔、六指孔及尾孔，空腔、竹节、缠线与细金属箍|
|Bamboo_Xiao、Xiao|xiao_01、xiao_02|修长紫竹，顶端 U 形缺口、前后开孔及下端束线|
|Sheng|sheng_01|环排十七根长短和管径有别的空心竹管、双峰轮廓、竹节、束圈、旧铜风斗与上扬侧吹嘴|

原位替换网格，沿用六个原对象。笙下部指孔采用深色细节模拟，未打通。材质为程序纹理，正式网页输出前需另行验证烘焙效果。乐器近景和网格校验通过，未逐面验证所有乐器与展架的接触或内部声道。近景见 Renders/Named 下的 boat.png、qin.png、winds.png 和 sheng.png。

## 空间对照

按主入口朝向，世界坐标 Y 递增为前至后，同排 X 递增为左至右。下表取原锚点或主体包围盒中心。池塘位于西侧，后院凉亭在分隔墙以东。

|固定 ID|中文|X|Y|
|---|---|---:|---:|
|central_waterside_pavilion_01|临水亭|-17.86|3.33|
|corridor_01|听雨长廊|-5.74|-7.56|
|front_center_wine_tea_room_01|酒茶室|4.50|-2.22|
|front_right_study_room_01|书斋|15.05|-7.42|
|main_gate_01|正门|5.81|-15.29|
|moon_gate_01|西月洞门|-4.12|1.12|
|moon_gate_02|东月洞门|12.82|1.12|
|moon_gate_03|水园月洞门|-7.68|8.54|
|observation_deck_01|观景台|-4.58|13.14|
|pond_01|荷塘水面|-16.29|1.53|
|rear_center_boudoir_01|闺阁|6.45|14.00|
|rear_left_gazebo_01|凉亭|-5.30|3.91|
|rear_right_music_collection_room_01|乐器与金石收藏室|15.56|7.68|
|swing_01|秋千|-20.12|-11.44|
|waterside_bridge_01|水中连桥|-12.37|5.93|

## 清单口径

8,578 个对象对应 3,591 项资产、4,298 个部件和 689 个辅助对象。辅助项包括碰撞体、触发器、行走面、灯光、相机、定位点、背景和枝叶母版。各资产按原有网格或组合计数，地被按丛、围墙按段、花床按组。门扇、窗棂、台阶、建筑灯笼和栏杆等归于建筑部件，合并网格内的单扇窗、单盏灯、单支发簪等无法可靠单独统计。未拆分网格。柳树单独登记两棵。

未发现可独立确认的杏树、松树、椿树、桂花树、桃树、李树、丁香、酴醾、芙蓉、蘋花、篱笆、溪河、沙洲、车马、独立蜡烛和计时器具等。未为这些项目补建或预留虚拟 ID。混合花床、背景和通用器物仅按可确认的组别登记，不能据此推断每种植物或容器内容物。

### vegetation · 3111

|类别|中文|数量|
|---|---|---:|
|bamboo_cluster|竹丛|10|
|chrysanthemum|菊花簇|6|
|crabapple_tree|海棠树|4|
|flower_bed|花丛|22|
|ground_cover|地被草丛|2852|
|lotus|荷莲|182|
|pear_tree|梨树|6|
|plum_tree|梅树|1|
|reeds|水草|19|
|willow_tree|柳树|2|
|wutong_tree|梧桐树|7|
### tableware · 38

|类别|中文|数量|
|---|---|---:|
|bamboo_whisk|茶筅|1|
|fruit_and_cakes|果点盘|3|
|sealed_wine_jar|酒坛|5|
|storage_jar|储物罐|3|
|tea_bowl|茶盏|4|
|tea_caddy|茶叶罐|1|
|tea_chest|茶盒|2|
|tea_cup|茶杯|3|
|tea_pot|茶壶|1|
|tea_saucer|盏托|3|
|tea_scoop|茶匙|1|
|tea_set|茶盘|1|
|wine_cup|酒盏|3|
|wine_ewer|酒壶|1|
|wine_flask|酒瓶|1|
|wine_pourer|酒注|1|
|wine_saucer|酒托|3|
|wine_warmer|温酒器|1|
### furniture · 42

|类别|中文|数量|
|---|---|---:|
|bedside|床头几|2|
|book_shelf|书架|1|
|bronze_plinth|铜器展台|1|
|canopy_bed|架子床|1|
|clothes_rack|衣架|1|
|display_shelf|博古架|1|
|dressing_table|妆台|1|
|drum_stool|鼓凳|11|
|flower_stand|花几|7|
|flute_rack|笛箫架|1|
|folding_screen|屏风|1|
|incense_stand|香几|1|
|manuscript_chest|书箱架|1|
|music_cabinet|收藏柜|1|
|needlework|绣台|1|
|overlook_song_table|观景台长案|1|
|pavilion_table|凉亭方桌|1|
|poetry_desk|诗案|1|
|qin_desk|琴案|1|
|sheng_stand|笙架|1|
|study_desk|书案|1|
|wardrobe|衣柜|1|
|wine_cabinet|酒柜|1|
|wine_table|酒茶长案|1|
|yoke_seat|木椅|1|
### transport · 1

|类别|中文|数量|
|---|---|---:|
|boat|小舟|1|
### writing · 101

|类别|中文|数量|
|---|---|---:|
|bound_volume|线装书|76|
|brush|毛笔|8|
|brush_rack|笔架|1|
|brush_washer|笔洗|1|
|inkstone|砚台与墨锭|3|
|open_book|展开书册|3|
|paperweight|镇纸|1|
|qin_score|展开琴谱|1|
|seal|印章|1|
|tied_scrolls|卷轴组|5|
|water_dropper|砚滴|1|
### collection · 30

|类别|中文|数量|
|---|---|---:|
|bronze_ding|铜鼎|7|
|collected_jar|藏罐|8|
|collected_porcelain|藏瓷|8|
|stele_rubbing|碑刻拓片|1|
|stone_seals|印章组|6|
### decor · 66

|类别|中文|数量|
|---|---|---:|
|bronze_mirror|铜镜|2|
|comb|梳篦|2|
|curtain|束帘|4|
|curtain_rod|帘杆|2|
|embroidery|刺绣绷架|1|
|flower_vase|花瓶|10|
|folded_silk|叠衣|3|
|hairpins|发簪|1|
|hanging_lantern|吊灯|1|
|hanging_robe|衣物|3|
|huadian|花钿盒|1|
|incense_burner|香炉|5|
|lidded_box|带盖木匣|10|
|mattress|褥垫|1|
|pillow|枕头|2|
|powder|粉盒|1|
|quilt|被褥|1|
|scent|香盒|1|
|shelf_porcelain|瓷器|5|
|standing_lamp|立灯|8|
|woven_runner|席垫|2|
### architecture · 27

|类别|中文|数量|
|---|---|---:|
|central_waterside_pavilion|临水亭|1|
|corridor|听雨长廊|1|
|front_center_wine_tea_room|酒茶室|1|
|front_right_study_room|书斋|1|
|garden_wall|院墙|13|
|main_gate|正门|1|
|moon_gate|东月洞门、水园月洞门、西月洞门|3|
|observation_deck|观景台|1|
|rear_center_boudoir|闺阁|1|
|rear_left_gazebo|凉亭|1|
|rear_right_music_collection_room|乐器与金石收藏室|1|
|swing|秋千|1|
|waterside_bridge|水中连桥|1|
### landscape · 169

|类别|中文|数量|
|---|---|---:|
|corner_piers|墙角柱组|1|
|front_court_large_riven_stone|前院铺地|1|
|front_entrance_external_apron|前院铺地|1|
|garden_lantern|园灯|1|
|garden_path|园路|12|
|garden_stone|墙脚石|22|
|mooring_post|系舟桩|1|
|open_pavilion_court_apron|后院铺地|1|
|outer_foundation_grass_reveal|庭院地形|1|
|pond|荷塘水面|1|
|pond_garden_moon_gate_landing|后院铺地|1|
|rear_axial_terrace|后院铺地|1|
|rear_court_boudoir_apron|后院铺地|1|
|rectangular_trim_and_garden_section|沙盘底座|1|
|rectangular_walnut_foundation|沙盘底座|1|
|rockery_stone|山石|14|
|shore_stone|岸石|104|
|stepping_stones|汀步|1|
|tiered_courtyard_terrain_with_pond_basin|庭院地形|1|
|tree_well|树池|1|
|west_lotus_basin_and_swing_glade|庭院地形|1|
### instrument · 6

|类别|中文|数量|
|---|---|---:|
|dizi|横笛|2|
|guqin|古琴|1|
|sheng|笙|1|
|xiao|洞箫|2|

## 校验与网站接入

- 重开备份和新文件比对。原有 8,580 个对象仅减少两株荷莲。全部保留对象的局部变换、世界矩阵（五位小数）、父级、集合及原自定义属性一致。顶点、面角索引及面材质索引摘要仅七项不同，材质槽仅六件乐器有变。相机焦距、活动相机、灯光能量和颜色、世界名称、渲染引擎与分辨率一致。详见 Renders/Named/v2_verify.log。
- 全部对象名与 asset_id 一致且唯一。筛选 role 为 asset 取得独立资产，按 root_asset_id 归组，用 parent_id 查询 Blender 实际父级。交互应先从命中部件回查根资产。后续保留已分配 ID，按 JSON 的 next_index 递增并更新登记，避免重跑全量排序。
- 项目中未发现依赖旧对象名的正式网站交互代码。原有自定义字段保留，能匹配旧名的 target 和 interaction 另写入 v2_target 和 v2_interaction。外部旧引用可用映射表迁移，两条移除记录的新名为空。原碰撞和触发代理保持不变，未重新贴合乐器外形。
- GLB 导出需启用自定义属性。六件乐器已试导并回读节点名称及六个 extras 字段，包含中文与布尔值。试导未包含材质，未做全园浏览器性能测试。Three.js 可读取 object.userData.asset_id。
- 系统缩略图缓存写入失败，工程保存及重开校验成功。
