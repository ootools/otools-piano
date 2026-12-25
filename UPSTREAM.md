# 上游与移植边界

## 引擎

选用 Yotam Mann 的 [tambien/Piano](https://github.com/tambien/Piano)（npm `@tonejs/piano@0.2.1`，MIT），配套 `tone@14.9.17`，而非把在线钢琴网页嵌入面板。`src/audio/engine.ts` 只加载 `build/piano/Piano.js`：包的顶层入口还会导出依赖 Node `events` 的外部 MIDI 输入模块，Vite 浏览器构建会因此失败。安装 `webmidi` 用于满足 peer 依赖，当前版本不接外部 MIDI 键盘。MIDI 文件生成使用 `@tonejs/midi@2.0.28`，与实时输入独立。

- 使用引擎的复音、力度分层、延音和采样插值。音域 MIDI 21–108，`velocities: 2` 对应层 6、12。`pedal: false` 和 `release: false` 只关闭额外机械声采样；踏板动作仍控制延音。
- `vite.config.ts` 在开发和构建阶段对固定版本的三个模块做适配，不写入 `node_modules`：`Salamander.js` 固定请求随包提供的 MP3，不按 WebView 的 `audio/mp3` 探测结果切到 OGG；`String.js` 将加载错误传给 `Piano.load()`；`Pedal.js` 让同一音频时刻内依次发生的踩下、松键和抬起按调用顺序生效。若上游源码与替换条件不符，构建会报错。升级时运行 `npm test` 检查实际经 Vite 处理的上游模块，并核对开发模式，避免依赖预构建绕过适配。
- `src/audio/` 负责本地音源地址、输出增益、混响、限幅、节拍器和调度；`src/domain/` 管理输入所有权、演奏记录、导入校验与 MIDI 编码。UI、主题、片段库和保存桥均由本项目实现，不依赖宿主仓源码。
- OTools 使用 npm 版 `otools-plugin-sdk`。保存文件先用注入的 `saveFile`，旧宿主可回退到 SDK 对话框；写入优先使用 `host.invoke('tools_webview_write_file', { request: { path, dataBase64 } })`，与宿主 Rust 命令的单一 `request` 参数一致。仅在缺少 `invoke` 时才使用 `writeHostFile`。取消对话框不写入、不下载，写入报错也不重试第二条路径。

## 音源

[Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3) 由 Alexander Holm 录制，乐器为 Yamaha C5。选取 Tone Piano [固定提交下的音源](https://github.com/tambien/Piano/tree/0cd2c034f820c53e83ab22f5c13bd490b9e4de85/audio)，每隔三个半音一个采样点，每层 30 个，共 60 个 MP3。未修改 MP3 内容。音源采用 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)，与代码许可分开。

`public/audio/samples.json` 记录来源、提交、署名、字节数和 SHA-256。`npm run samples:verify` 仅读取本地文件；维护命令 `npm run samples:sync` 只用于从固定上游补齐缺失文件，不在开发启动、打包或运行时调用。更新上游时须核对 `Salamander` 采样命名、力度映射、深层导入路径与许可文件。

## 分发

单合包脚本沿用 OTools 同级插件 `otools-v2ex` 的 ZIP32 格式和 `otools-linuxdo` 的清单重复字段检查，独立保存在本仓。`dist/licenses/dependencies.txt` 随前端产物分发，根目录另有 `LICENSE`、`THIRD_PARTY_NOTICES.md`。完整依赖版本见 `package-lock.json`。
