# 钢琴 · Piano for OTools

一架可离线弹奏的采样钢琴。基于 [Tone Piano](https://github.com/tambien/Piano) 和 Salamander Grand Piano 的 Yamaha C5 采样，面向 OTools 重新实现了琴键、录制、回放和片段库。插件不需要账号，不访问麦克风，也不需要运行独立音频服务。

## 安装与第一次演奏

1. 在 OTools（清单最低版本 0.9.8）的插件仓库选择「本地安装」，打开 `dist-pack/otools-piano-0.1.0.oplg`。无需解压。
2. 搜索「钢琴」或 `piano`。点击「开启钢琴」允许 Web Audio 启动，等到「准备就绪」。首次需要解码本地采样；若失败，可点「重新加载」。
3. 从 `A S D F G H J K` 开始。默认可见 C3–C6，`A` 对应中央 C（C4）。点击上方缩略键盘可浏览 A0–C8 全音域。鼠标或触控可按住并滑过琴键。

| 操作 | 快捷键 |
| --- | --- |
| 从当前基准音开始，按半音升高 | `A W S E D F T G Y H U J K O L P ; '` |
| 降 / 升一个八度 | `Z` / `X` |
| 临时延音 | 按住空格；点击「延音踏板」可锁定 |
| 开始录制 / 停止并保存 | `R` |
| 全部停止、松开按键和踏板 | `Esc`，或切出窗口 |

音色面板可调音量、力度、混响和节拍器（40–240 BPM，2/3/4/6 拍）。节拍器不会录进片段。可对片段和示例进行回放、循环、MIDI 导出及 JSON 备份。

## 片段与备份

录制保存的是**演奏事件，不是音频**。片段、语言和设置保存在当前插件页面的本地存储。最多 50 个片段，每段最多 30 分钟；接近 20,000 个事件时自动收尾。如果空间不足，请在关窗前导出未保存的片段。清理应用数据、切换宿主或重装前也建议先备份。

- **导出 MIDI**：标准 MIDI 文件，包含速度、力度、音符时长和 CC64 延音，可在其他音乐软件中继续编辑。不包含音色采样、混响或节拍器声。
- **备份 JSON**：可在本插件重新导入，保留原始事件。限 4 MiB，导入创建独立副本，不覆盖已有录音。不能直接导入 `.mid` 或音频。
- 宿主内优先使用文件保存对话框，取消即终止；普通网页预览使用下载。片段库与开发/预览地址的存储不共享。

## 本地开发

Node.js ≥ 22.18，使用 npm 锁文件。除了首次安装依赖，构建与打包均使用仓库内的音源，不需要联网。

```sh
npm ci
npm run dev              # http://127.0.0.1:6685
npm test                 # 领域、调度、Vue DOM 交互、打包回归测试
npm run samples:verify   # 核对 60 个采样的长度和 SHA-256
npm run pack             # 类型检查、构建、打包、回读校验
npm run verify           # 单独检查已生成的 dist-pack
npm run preview          # 生产预览 http://127.0.0.1:6686
```

生成单个跨平台前端 `.oplg`，没有 native、sidecar 或外部音源依赖。兼容性取决于宿主 WebView 的 Web Audio 和 MP3 支持。验证范围与待实机检查项见 [docs/VERIFICATION.md](docs/VERIFICATION.md)。

插件代码采用 [MIT](LICENSE)；采样为 Alexander Holm 的 CC BY 3.0 作品，详见 [移植记录](UPSTREAM.md) 与 [第三方声明](THIRD_PARTY_NOTICES.md)。

## 发布

[GitHub Releases](https://github.com/ootools/otools-piano/releases) 提供安装包与 `SHA256SUMS`。将 `plugin.json`、`package.json` 和锁文件的版本同步后推送 `v<版本>` 标签，`release-plugin` 会检查版本、运行测试、校验采样、构建单合包并创建 Release。仓库变量 `OTOOLS_PUBLISH_MARKET=true` 时使用 `release` 环境的 `XYCLOUD_PAT` 同步市场。

补发时手动运行该工作流，`release_tag` 填已有版本标签，取消 `dry_run` 并按需勾选 `publish_market`。不要移动已发布的标签。发布脚本和测试移植自 `ootools/otools-zitext`，不打入插件。
