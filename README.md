# 芒种之前 · 地点铭牌

解压后双击 index.html。无需联网。引入 fonts.css 和 plate.js 后即可使用以下组件。

```html
<link rel="stylesheet" href="fonts.css">
<script src="plate.js"></script>
<water-plate label="鱼嘴" state="quest"></water-plate>
```

使用 setAttribute('label', '飞沙堰') 修改文字。监听宿主 click。state 支持 default、hover、pressed、quest、done、locked。导出的 JSON 记录 CSS 变量，读取后用 Object.entries(config).forEach(([k,v])=>element.style.setProperty(k,v)) 应用到地图容器。宽度和高度有文字保护下限。--hit 独立控制触摸尺寸。马善政、文楷只有 400 字重，用笔画加粗微调。宋体支持可变字重。字体横排固定展示未加描边的样张。

## 素材
- ref.png 用户第一张图，1672 × 941。sample.png 仅作对照，截取自 (403,145)，202 × 74。黑龙滩水库外缘约 x432–574、y165–199。x450 处上部 #f6f3e7，下部 #edebdc。按 35 px 高、内线偏移 3.65 px 重绘。纸纹由 SVG 滤镜生成。
- map.png 用户第二张图。修改 #map 的 background 或在预览页选择替换。当前点位不代表实际地理位置。
- mashanzheng.ttf 为 [MaShanZheng-Regular.ttf](https://github.com/google/fonts/tree/main/ofl/mashanzheng)，lxgwwenkaitc.ttf 为 [LXGWWenKaiTC-Regular.ttf](https://github.com/google/fonts/tree/main/ofl/lxgwwenkaitc)。均从 Google Fonts 的 jsDelivr 镜像获取。
- notoserifsc.ttf 为本机 NotoSerifSC-VF.ttf，© 2017–2023 Adobe。内嵌授权 SIL OFL 1.1，附 [Google Fonts 授权正文](https://github.com/google/fonts/tree/main/ofl/notoserifsc)，版权行按本机文件填写。
- 三款字体均为 SIL OFL 1.1，允许随商业游戏嵌入和分发，需保留对应同名 txt 版权和授权声明，不得单独售卖字体。未包含汇文明朝体。
- desktop.png、mobile.png、compare.png 为 Chrome 截图。
新版采用 18px 霞鹜文楷 TC，字距 0.6px。bronze.png 为 ImageGen 生成的无字材质稿，组件使用其中的纸纹，铜边以 SVG 绘制。请将 bronze.png 放在 HTML 同目录。detail.png 为三倍像素密度细节截图。
