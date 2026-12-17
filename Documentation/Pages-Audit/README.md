# 易安小院 · 高清模型与 GitHub Pages 部署评估

本次只读原模型，在独立副本安装、构建和试载。没有修改正式配置、交互、诗词、场景或 Blender 工程，没有创建 Release、推送或部署。示例文件放在文档目录，未启用自动执行。

**建议保留高清。** 用同仓库固定版本的 Release 保存高清 gzip，Actions 校验后构建，Pages 仅发布 Website/dist。模型无需入 Git，浏览器无需跨域访问 Release。现有小模型适合作为日后自愿选择的轻量预览，近距离寻物和赏花优先用高清。

## 1　模型实测

以 1 MiB = 1,048,576 字节计。高清列在内存中解压后解析，另两列直接解析 GLB 的 JSON、访问器、索引和内嵌图像。未运行任何模型生成脚本。

|指标|原始 GLB|高清 gzip|网页 GLB|
|---|---:|---:|---:|
|文件字节|243,245,612|151,498,413|38,677,520|
|MiB|231.98|144.48|36.89|
|节点 / 引用网格的节点|7,917 / 7,880|7,917 / 7,880|7,917 / 7,880|
|网格定义 / 图元|2,011 / 11,757|2,011 / 11,757|1,919 / 11,546|
|网格定义逐图元顶点|8,371,613|8,371,613|1,818,175|
|按 POSITION 访问器去重顶点|8,371,613|8,371,613|1,811,075|
|网格定义三角形|12,450,124|12,450,124|1,937,293|
|节点实例展开顶点|25,686,465|25,686,465|3,546,668|
|节点实例展开三角形|38,977,966|38,977,966|3,315,016|
|材质 / 纹理 / 图像|117 / 1 / 1|117 / 1 / 1|116 / 1 / 1|

顶点统计按 POSITION.count，三角形取索引数量除以三。展开数计入共用网格的各节点，不代表单帧屏幕可见数量，也不包含网站启动后另建的寝具、衣架等几何。三份 audit*.json 提供逐物件数据，数组依次为网格引用数、图元数、顶点数、三角形数。

|按物件类别展开|原始与高清顶点 → 网页顶点|原始与高清三角形 → 网页三角形|三角形降幅|
|---|---:|---:|---:|
|建筑|668,905 → 624,820|596,284 → 566,988|4.91%|
|植被|22,038,262 → 2,150,722|33,938,130 → 1,771,602|94.78%|
|家具|541,855 → 131,588|845,856 → 171,682|79.70%|
|装饰|1,966,217 → 250,738|3,007,050 → 352,728|88.27%|

全场景实例三角形减少 91.50%。水亭主体 42,434 面、架子床主体 40,068 面均保持，水桥从 30,948 降至 20,416，梨树从 1,980,940 降至 74,679，鼓凳从 55,468 降至 2,498。网页脚本 tools/prepare-web-model.mjs 逐类设预算，执行 Meshopt 简化，部分植被使用 simplifySloppy，再去重、量化法线、重排和 EXT_meshopt_compression 编码。法线分量由 float32 变为有符号 8 位。两版均有清漆、发光强度和灯光扩展。网页材质名列表少 LanternPaper.002，不能仅凭名称断定灯纸消失。

内嵌 Misty_Inlet PNG 均为 800 × 1000，1,493,184 字节，SHA-256 均为 b1bbec270ae7bfae233fee69a3c99440d16fba1867785f8505726346c1782e57。没有再次压缩或缩小该图的证据。网站还用程序化材质，模型的纹理计数不涵盖网页封面、着色器等资源。

**同机位实拍**　用 Chrome、同一网站和相机，在隔离环境切换传给 GLTFLoader 的文件。远景水亭、屋脊和桥的位置及主要轮廓接近。网页版本梨花更碎、叶缘尖锐、枝间空隙变大，凳腿和镂空圈明显棱角化。该测试验证可载入与画面，未对小模型做全任务通关测试。左高清，右网页，原始 GLB 与高清解包结果字节相同。

![三组机位](compare.png)

原尺寸配对　[庭院高清](garden-hd.png) / [网页](garden-web.png) · [梨花高清](pear_tree_01-hd.png) / [网页](pear_tree_01-web.png) · [鼓凳高清](drum_stool_01-hd.png) / [网页](drum_stool_01-web.png)

## 2　构建依赖和校验

- Website/vite.config.ts 从 ../Exports/yi_an_courtyard_hd.glb.gz 读取内容。旧 modelSize() 对 ../Exports/yi_an_courtyard.glb 做 stat，用于开发响应 X-Model-Size 和正式 scene/archive.js。原件缺失会构建失败，原件与 gzip 不同版本还可能产生错误长度。
- tools/prepare-hd-model.mjs 仅读取原件，通过 Node gzip level 5 写入临时文件再重命名到高清包。没有依赖 web 模型、Blender 或额外纹理。它用于本地发布新模型，可能替换已有包，CI 不应运行 prepare:hd 或 prepare-web-model.mjs。
- 现有 archive.js 和隔离构建都记录 parts=25、bytes=243245612。gzip 尾部 ISIZE、GLB 头长度、实际解压计数、原始文件大小四者均一致。ISIZE 是末成员长度模 2³²，不能单独证明文件完整。
- [已实测配置](vite.config.ts.example) 将 modelSize 改为流式解压计数。zlib 校验 gzip，检查 GLB 魔数、版本 2、头部声明长度，计算原始 SHA-256。CI 还验证下载文件及重新拼接的 gzip 哈希。示例为本项目设置 512 MiB 解压保护阈值，模型增大时应重新做内存评估。构建期间保持输入不变，开发服务更换模型后重启以刷新缓存。尾部附加核对限本项目单成员包。
- 压缩包 SHA-256 为 ff3fb473fcb8ade6f30aa4819460e016515874b5b5b0026f41f767f740d9e66a
- 原件和高清解压 SHA-256 为 29dfb4f40368db1f51d783e0a9e1d488b5e27e5942056e656bf31d471a031976
- 网页 GLB SHA-256 为 7fc68490b98a501cb9f66e8ea84ab6fa08fa455542eaab6cf96067f9fde4bf15

## 3　文件清单与发布流程

建议以项目根为仓库根，首轮按白名单提交，避免整目录添加。若工作站还需版本管理其他源文件，先排查体积、授权和历史。

|去向|内容|
|---|---|
|Git 必需|Website/src/**、Website/public/**、Website/package.json、Website/package-lock.json、Website/tsconfig.json、Website/vite.config.ts（采用示例）、asset_data/{interaction_manifest,poetry,rooms,asset_inventory}.json、.github/workflows/pages.yml（采用示例）|
|Git 建议|.gitignore、Website/tools/**、Website/tests/**、Website/README.md、asset_data/procedural_materials.json、必要的模型制作脚本和说明。测试依赖的本地审计文件按需单独管理|
|Release 必需|yi_an_courtyard_hd.glb.gz 一份，沿用文件名。可选另附 SHA256SUMS 与版本说明，可信哈希仍须随仓库版本锁定|
|仅工作站或独立备份|原始 GLB、网页 GLB、Blender 工程及源素材。Release 高清包可还原 GLB，无法还原 Blender 的编辑工程|
|不提交|Exports/、Website/node_modules/、Website/dist/、生成的 Website/index.html、.pages-audit-*/、本地缓存、渲染输出和密钥|

1. 先提交源代码和忽略规则，在同一仓库创建并发布模型 Release。示例标签 model-v1.0.0 仅为建议，当前未创建。首次启用部署工作流前确保 Release 已存在。
2. 采用配置示例，按实际主分支调整 [工作流模板](pages.yml.example) 中两处 main。仓库 Settings → Pages 选择 GitHub Actions。示例用 gh release download 明确指定标签、仓库、文件名和 Exports 目录，只给下载步骤提供同仓库只读令牌。
3. 在 Website 运行 npm ci 和 npm run build，校验分块哈希、长度和产物大小，只上传 Website/dist。发布作业需构建成功且位于主分支，使用 github-pages 环境和 Pages 写入、OIDC 权限。保留现有相对路径 base，支持 /YiAn-Courtyard/。示例用官方主版本标签，严格环境可锁定审查过的完整提交 SHA。
4. 首次上线后验证封面、步行、物品拾取、词集、刷新存档与浏览器网络面板。Pages 与本地文件属于不同来源，浏览器本地存档不会自动跨域迁移。
5. 后续单改代码或词库，沿用模型标签和哈希。模型更新时从本地新版 GLB 生成新包，发布新标签，更新 MODEL_TAG、GZ_SHA256、GLB_SHA256，连同对应清单和交互 ID 一起验证。不要覆盖旧标签，回滚时恢复匹配的代码、数据与哈希。可按 gzip 哈希缓存 Actions 下载，恢复缓存后仍校验。

## 4　真实构建与性能

Windows，Node 24.15.0，npm 11.12.1，Vite 7.3.8。隔离 Exports 只有高清 gzip，npm ci 新装 51 包，npm run build 包含 tsc --noEmit 并成功，Vite 报告 20.34 秒，不含安装和远程下载。分块验证脚本单独运行通过。与现有 dist 的 36 个文件逐一比对 SHA-256，差异 0。GitHub 托管运行器、Release 下载及线上部署未执行。

|产物|实测|
|---|---:|
|dist 全部 36 文件|215,660,133 字节，205.67 MiB|
|scene 含索引 26 文件|201,998,590 字节，192.64 MiB|
|最大单文件|8,388,634 字节|
|预期后续同规模构建|约 206 MiB，模型 gzip 每增加 1 MiB，静态分块约增加 1.33 MiB|

生产版每次将 6 MiB 压缩字节编码成约 8 MiB Base64 JS，最后一块较短。Website/src/main.ts 先加载三份 JSON，再由 garden.load 调用 payload.ts。开发 HTTP 拉单个 bin，生产 HTTP 和 file: 均读 archive.js 后逐块注入脚本、atob、流式解压，全部字节写入预分配缓冲后才交给 GLTFLoader。file: 另用 offline-data.js。封面显示时已经启动加载，进入按钮等模型就绪才启用。分块是全量串行传输，没有按房间延迟加载。发布版不会再请求开发 bin 或另外两份模型。

本地 Vite preview 子路径，Chrome 无头软件渲染，同页首访与普通刷新各一次。两次均观测到 26 个唯一 scene 请求，无重叠、无同次重复，单次 Resource Timing transferSize 合计 150,933,667 字节，包含响应头，受 HTTP 压缩影响。首访约 61.58 秒就绪，其中模型请求跨度 41.03 秒；刷新约 53.02 秒就绪，请求跨度 38.97 秒。两次零传输命中均为 0。该结果不能预测实际 CDN、用户显卡和网络，也不证明 Pages 永远不会缓存。静态文件大小与线上传输量需分开计算。以 151.5 MB、稳定 20 Mbps 为例，仅传输约需 61 秒，另有解析和 GPU 成本。

**建议按以下顺序优化，均未修改正式网站。**

1. 首发保留现有高清链路。进度分下载、解压、场景准备三个阶段。当前按块计数，可改按实际字节。失败只重试当前块，设置超时与有限退避，避免整个页面重载。别并发执行当前 JS 分块，它们共用 window.courtyardChunk。
2. 下版优先做按内容哈希版本化。让构建产出的主脚本与清单绑定同一版本，分块放 scene/<压缩包哈希>/ 下，保持版本不变时 URL 稳定。考虑旧页面仍请求旧版本的问题，更新失败提示刷新。浏览器依赖标准缓存头，必要时 HTTPS 下用 Cache Storage 按版本缓存验证成功的块，配合空间检查、失败回退和旧版本清理。不要把大模型塞进 localStorage。线上复测 200/304、实际传输量及跨版本一致性。
3. 再评估 Pages 专用二进制分块，用 fetch 按序流式解压，可小窗口预取 2 块，保持解压顺序和内存上限。保留 file: 原 JS 链路作为独立离线构建，不要在同一站点重复发布两套资源。相同非模型资源下纯二进制版估计约 157.16 MiB，减少 Base64 处理和磁盘开销，实际网络节省取决于 HTTP 压缩。单一 gzip 不能直接独立解压中间块。按房间加载需要重构资源与碰撞、交互依赖，本次不建议。
4. Pages 发布体积上限 1 GB，月带宽软限 100 GB。按每次完整传输约 151–202 MB 粗算约 495–660 次冷加载就接近软限，尚未计其他资源。公开推广后应监测流量，若超出预算再考虑支持跨域与缓存控制的静态对象存储。Release 只作为构建来源，不会替网站承担访问流量。

## 官方依据

[Git 单文件限制](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github) · [Git LFS 与 Pages](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage) · [Release 单资产低于 2 GiB](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases) · [Pages 容量及带宽](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Pages 工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [gh release download](https://cli.github.com/manual/gh_release_download)
