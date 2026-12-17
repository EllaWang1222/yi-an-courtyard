# 易安小院 · 庭院漫游

## 打开与游览

双击本目录的 index.html，或双击 dist/index.html。保持发布目录中的文件完整。浏览器本地文件地址与 HTTP 地址各自保存进度。

- 俯览时拖动旋转，滚轮缩放。步行时用 WASD 或右下角摇杆移动，拖动画布转向。
- 庭院导览可前往房间和任务。酒茶桌、书案和小舟附近也会出现对应入口。
- 酒席寻杯需要折叠题面后点桌上的实际杯盏。答错罚时 2 秒。
- 词笺在闺阁物件旁拾取，再点词意所写的物件归位。书斋的提示数从两次开始，每完成一项任务补一次。
- 点击右侧漱玉词收集进度，可按正集和存疑集翻阅。词句保留所在词篇的原序。
- 「重新游览」清空本地址的任务、词句和已插花枝，并把提示恢复为两次。

## 高清资产与发布

本版采用原始 243 MB GLB 全量几何及材质，开启抗锯齿及设备原生像素比例。场景传输包约 151 MB，解压数据与完整 GLB 的 SHA-256 相同。发布时模型分为多个文件。实测俯览约 3,898 万三角面，高清首次加载时长取决于设备和网络。

把 Website/dist 的**内容**作为 GitHub Pages 发布产物，完整保留 scene 中的索引和各分段，以及 .nojekyll。双击离线版还使用 offline-data.js。资源通过相对路径解析。

## 开发与复核

在 Website 下运行：

```powershell
npm.cmd ci
npm.cmd run dev
npm.cmd run build
npm.cmd run preview
```

源 GLB 更新后，在构建前运行 npm.cmd run prepare:hd。场景结构更新时，重新生成房间导航和资产数据。重新生成语料时，Scripts/build_interaction_data.py 会保留指定的「极目犹龙骄马，流水轻车。」补句。

运行 node tests/quest-regression.mjs 复核主要玩法。加 --offline 复核双击入口，加 --production 验证生产发布的子路径。可用 YIAN_CHROME 指定本机 Chrome 路径。

## GitHub Pages 高清发布

仓库根目录保留 Website、asset_data 下的 interaction_manifest.json、poetry.json、rooms.json、asset_inventory.json、Documentation/Web_Walk_Check.json、.github/workflows/pages.yml 和 .gitignore。不要提交 Exports、Blender、node_modules 或 dist。

1. 在 EllaWang1222/yi-an-courtyard 中先准备 main 分支。Release 需要指向已存在的提交。空仓库可先只提交 README 和 .gitignore。
2. 首次建议新建固定 Tag `model-v1.0.0`，发布 Release，并附加未经处理的 Exports/yi_an_courtyard_hd.glb.gz。检查资产名和 151498413 字节的长度。将工作流中 MODEL_TAG 的值从 SET_RELEASE_TAG 改为已发布的实际 Tag。未配置时流水线会中止。
3. 在 Settings → Pages → Build and deployment 选择 GitHub Actions。推送到 main 或在 Actions 中对 main 手动执行 YiAn HD Pages。只发布 Website/dist，地址为 https://ellawang1222.github.io/yi-an-courtyard/ 。
4. 模型换版时使用新 Tag，更新 tools/verify-hd-model.mjs 中经原始 GLB 和传输包独立核对的长度及 SHA-256。不要覆盖已有 Release 资产。仅更新页面时沿用原 Tag。

在 Website 目录复核发布构建。Pages 模式只读取同级 Exports 中的高清 gzip，开发服务器和普通构建仍需要原 GLB。校验脚本使用 Node 内置模块，建议 Node 24.15.0。

```powershell
node tools/verify-hd-model.mjs
npm.cmd ci
npm.cmd run build -- --mode pages
node tools/verify-dist.mjs
node tests/pages-regression.mjs pages
node tests/pages-regression.mjs offline
node tests/pages-regression.mjs dev
```

浏览器测试可用本机 Chrome 或 Playwright Chromium。没有 Chrome 时运行 `npx playwright install chromium`。测试使用独立浏览器上下文，不读取个人存档。Pages 测试只挂载小写的 /yi-an-courtyard/ 子路径。

构建沿用相对路径、IIFE 和 6 MiB gzip 分块。archive.js 的 bytes 为解压后的 GLB 长度。构建只生成 dist 入口，保留现有 Website/index.html。若将来修改页面结构，需独立核对离线入口。构建不会自动清空 dist，遇到额外文件时校验会拒绝发布，请先检查文件来源。

