# 部署到 GitHub Pages

整个应用是**纯静态**的：PDF 解析、章节识别、词条提取、音标查询都在浏览器里完成，
数据存在浏览器 IndexedDB。所以只需要一个静态托管，不需要服务器、数据库或函数。

---

## 一、仓库结构（部署相关）

```
index.html              根目录跳转文件：访问 https://<用户名>.github.io/<仓库名>/ 时跳到 web/
web/                    网站本体（Pages 实际发布的内容）
  index.html            应用入口
  css/ js/              样式与前端逻辑（js/core/ 是浏览器内解析内核）
  data/ipa/             ipa-dict 音标数据（MIT，约 4.6MB，必须提交）
  vendor/pdfjs/         pdf.js（Apache-2.0，必须提交）
  sample/               内置示例词表（自己生成的 Demo，可安全公开）
app/  tests/  tools/    本地 Python 版与命令行工具（Pages 用不到，但值得留在仓库）
```

**打开网址**

* `https://<用户名>.github.io/<仓库名>/` → 自动跳到 `/web/`（靠根目录那个 `index.html`）
* `https://<用户名>.github.io/<仓库名>/web/` → 直接打开应用

## 二、开启 Pages

仓库 → **Settings → Pages**：

* Source 选 **Deploy from a branch**
* Branch 选 **main**，目录选 **/ (root)** → Save

首次开启后等 1–2 分钟；之后每次提交都会自动重新构建。

## 三、怎么把文件放进仓库

### 方式 A：网页上传（不用装任何工具）

GitHub 网页上传有两个限制：**一次少于 100 个文件**、**会跳过隐藏文件**（如 `.gitignore`）。
所以不要拖整个项目目录，用按路径分好的发布包（87 个文件，正好在限制内）：

1. 仓库 → **Add file → Upload files**
2. 把解压后的内容整体拖进去（保持目录结构）
3. 填写提交信息 → **Commit changes**

> 只想改单个文件时：先进入对应目录（例如 `web/js/`），再 Upload files，
> 文件就会落在当前目录，同名文件会被替换。

### 方式 B：Git 命令行（推荐，之后更新更省事）

```bash
git clone https://github.com/<用户名>/<仓库名>.git
cd <仓库名>
# 放入/修改文件后
git add -A
git commit -m "更新"
git push
```

推送后 Pages 会自动重建。用 GitHub Desktop 也能达到同样效果。

## 四、Pages 上的能力边界（重要）

Pages 只托管静态文件，**没有服务端**。因此：

| 功能 | 在 GitHub Pages 上 |
| --- | --- |
| 英/美音标 | ✅ 内置 ipa-dict（6.5 万 / 12.6 万条），完全离线 |
| 英/美发音 | ✅ 点击时浏览器直接播放词典真实录音 |
| 章节识别 / 词条提取 | ✅ 全部在浏览器内完成 |
| 扫描版 OCR | ⚠️ 需联网从 CDN 加载 tesseract.js；手机上不建议处理整本扫描本 |
| 中文释义 | ⚠️ 浏览器直连在线词典，国内网络可能访问不到 —— 见下方"推荐用法" |

### 推荐用法（中文释义 100% 可靠）

**在电脑上解析 → 导出词表 → 在网页导入**：

1. 电脑上打开本地版（`python run.py`）上传 PDF → 解析 → 校验章节 → 生成词表
2. 单词书页面点 **「导出词表」** → 得到 `书名.wordbook.json`（含中文释义、英美音标、章节页码）
3. 打开 Pages 站点 → 首页 **「导入词表 JSON」** → 选该文件

导入的词表**自带**全部释义和音标，不依赖任何在线服务。想先看效果可点「载入内置词表」。

## 五、更新与排错

* 提交后 Pages 需要 **1–2 分钟**重建（Settings → Pages 或仓库 Deployments 可看进度）
* 页面行为还是旧的？**强刷** `Ctrl + F5`；手机用无痕窗口或清站点缓存
* 白板 / 提示"前端文件不完整"？说明 `web/` 下有文件没传成功。在浏览器直接打开
  `.../web/js/api.static.js` 和 `.../web/vendor/pdfjs/pdf.min.mjs`：
  看到 404 就是缺文件 → 重新上传完整发布包
* 发音只能播一次？已修复（记住可播放地址、重播失败会给提示）。仍复现就强刷一次

## 六、隐私

* 上传的 PDF、解析结果、学习进度**只存在你自己的浏览器**，不会上传到 GitHub 或任何服务器
* 换设备 / 换浏览器 / 清缓存后是空的：重新导入词表 JSON 即可
* 教材词表属于第三方版权内容，建议仓库设为 **Private**

## 七、邮箱账号与跨设备同步

账号功能由项目自带的 Python 服务提供，不依赖第三方登录：

* `POST /api/auth/register`：邮箱 + 密码注册并登录
* `POST /api/auth/login`：邮箱 + 密码登录
* `GET /api/auth/me`、`POST /api/auth/logout`：查询会话与退出
* `GET/POST /api/account/state`：同步宠物与循环播放等浏览器状态

每个账号的单词书和学习记录存放在 `data/users/<用户ID>.sqlite3`，账号表存放在
`data/accounts.sqlite3`。密码使用 PBKDF2-HMAC-SHA256 + 随机盐，不能还原为明文。

### 方式 A：由同一个 Python 服务提供网页和账号（最简单）

```powershell
.\run.ps1
```

打开 `http://127.0.0.1:8000`，点击顶栏 **登录 / 注册** 即可。这个模式在自己的电脑上
工作，但其他设备不能访问 `127.0.0.1`。

### 方式 B：GitHub Pages 前端 + 公网 HTTPS 账号后端

1. 把同一个 Python 服务部署到支持常驻进程和持久磁盘的平台，并绑定 HTTPS 域名；
2. 公网部署建议设置环境变量：

```text
VOCAB_HOST=0.0.0.0
VOCAB_REQUIRE_ACCOUNT=1
VOCAB_ADOPT_GUEST_DATA=0
VOCAB_CORS_ALLOW_ORIGIN=https://<用户名>.github.io
```

3. 修改 `web/config.js`：

```js
window.VOCAB_APP_CONFIG = { apiBase: "https://你的账号后端域名" };
```

4. 重新提交到 GitHub Pages。浏览器会改用该 HTTPS 地址的账号与词库 API；手机上登录同一
   邮箱账号后即可读取同一份单词书、收藏、掌握记录和宠物进度。

> 重要：GitHub Pages 本身只托管静态文件，不能保存账号或运行 SQLite。只上传到 GitHub
> Pages、且 `apiBase` 仍为空时，页面会显示“本地模式”，账号按钮会说明尚未连接账号服务。
> 公开后端必须有持久化磁盘，否则重启服务后账号和同步数据会丢失。设置
> `VOCAB_REQUIRE_ACCOUNT=1` 后，游客数据库不会对匿名访问者开放。
