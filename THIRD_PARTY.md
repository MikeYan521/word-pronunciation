# 第三方组件与数据

本项目自身的代码以 MIT 许可发布（见 `LICENSE`）。以下第三方内容随项目分发，
各自保留原有许可证：

| 内容 | 位置 | 许可证 | 说明 |
| --- | --- | --- | --- |
| ipa-dict 音标数据 | `web/data/ipa/en_UK.txt`、`en_US.txt` | **MIT** | 英式 65,119 条 / 美式 125,927 条。许可证全文见 `web/data/ipa/LICENSE-ipa-dict.txt`。来源：<https://github.com/open-dict-data/ipa-dict> |
| pdf.js | `web/vendor/pdfjs/` | **Apache-2.0** | 浏览器内解析 PDF。许可证全文见 `web/vendor/pdfjs/LICENSE`。 |
| Lowin 登录/注册界面 | `web/vendor/lowin/`、`web/js/pages/account-page.js` | **MIT**，Copyright (c) 2018 itskodinger | 独立登录/注册卡片与翻转动画，已中文化并适配项目配色。许可证全文见 `web/vendor/lowin/LICENSE.txt`。来源：<https://github.com/nauvalazhar/lowin> |
| tesseract.js（可选） | 不在仓库内，运行时按需从 CDN 加载 | Apache-2.0 | 仅扫描版 OCR 时加载 |
| Free Dictionary API（可选） | 服务端函数调用 <https://dictionaryapi.dev> | MIT 项目 | 音频来自 Wiktionary / 维基媒体 |

## 界面设计系统

UI 令牌（颜色、字号、圆角、间距、阴影、组件规则）取自
[VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md)（MIT）
中的 **Notion** DESIGN.md，仅使用其设计规范数值，未复制其它项目代码。

## 未采用的开源项目（调研结论）

* `yusufdinc974/LinguaReader` —— **无 LICENSE**（保留所有权利），未使用其代码。
* `Ironship/WordHunter` —— AGPL-3.0，会带来传染性许可要求，未使用其代码。
* `analystsandeep/pdf-text-to-speech-reader` —— 使用浏览器合成语音，与本项目
  "真实英美录音"的目标不符，未接入。

## 家园系统的设计参考

以下项目仅用于借鉴状态建模和交互方式，没有把其完整应用、框架或美术素材打包进本项目：

| 项目 | 许可证 | 借鉴内容 |
| --- | --- | --- |
| [Shiz0id/webfarmville](https://github.com/Shiz0id/webfarmville) | **MIT**，Copyright (c) 2026 Shiz0id | 纯 reducer、家具占地与碰撞、宠物 idle/walk/rest 行为、带版本的本地存档 |
| [cocolocow/cocoworking](https://github.com/cocolocow/cocoworking) | 源码 **MIT**，Copyright (c) 2026 Coco Working | 网格吸附与按深度排序的家具编辑思路；未使用其另行商业授权的 Pixel Salvaje 素材 |
| [iamwillie/companion](https://github.com/iamwillie/companion) | **MIT**，Copyright (c) 2026 Willem Britz | 按真实经过时间计算宠物需求衰减、默认值合并和离开页面保存 |
| [JamesTheGiblet/petteomocha_v2](https://github.com/JamesTheGiblet/petteomocha_v2) | **MIT**，Copyright (c) 2025 James The Giblet | 喂食、玩耍、睡眠等需求驱动动作的玩法参考；未复用其单文件实现与远程字体 |

`bsawyer/tamagotchi` 缺少独立 LICENSE 文件，素材授权说明不完整，因此未复制其代码或素材。

## 关于用户上传的教材

本项目不包含任何教材原文。`data/`、`outputs/`、`web/sample/` 已被 `.gitignore`
排除——它们可能包含你导入的教材词条，属于第三方版权内容，请勿随仓库公开。
