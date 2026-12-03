# 用 GitHub Actions 构建安装包

工作流文件：[Build installers](../.github/workflows/build-installers.yml)。不需要在自己的电脑上安装 Windows、macOS 或 Rust；三个系统由 GitHub 托管的 runner 构建。

## 第一次使用

1. 将项目代码、`package-lock.json`、`src-tauri/Cargo.lock` 和 `.github/workflows/` 提交到本地 Git。`node_modules/`、`dist/`、`src-tauri/target/` 与本地安装包不需要提交。
2. 进入仓库的 **Actions** 页。如果 GitHub 提示开启 Actions，启用仓库工作流。
3. 在要构建的提交上创建与应用版本一致的标签并推送（当前为 `v1.0.3`）。标签指向的提交必须包含本工作流；已创建的本地标签无需重复创建。
4. 在 **Actions → Build installers** 查看该标签的运行。检查、三个平台构建和发布作业都成功后，进入该标签的 **Releases → Assets** 下载安装包。
5. Release 同时提供 `SHA256SUMS.txt` 和各平台的 `build-info-*.json`。运行页面的 **Artifacts** 还保留各平台 ZIP，解压后也能取得安装包。

该项目的仓库入口：<https://github.com/xushujin/dotpet/actions/workflows/build-installers.yml>。

创建并推送当前版本标签（若本地标签已存在，只执行 push）：

```bash
git tag -a v1.0.3 -m "Dotpet 1.0.3"
git push --atomic origin master refs/tags/v1.0.3
```

标签推送会同时上传它引用的提交。上述原子推送同时更新 `master`；分支推送本身不运行工作流。已发布的标签应保持不变，后续版本使用新版本号和新标签。

## 会产出什么

以当前版本 `1.0.3` 为例：

| Artifact 名称                  | 安装包                     | 支持的架构                      | 构建机器       |
| ------------------------------ | -------------------------- | ------------------------------- | -------------- |
| `Dotpet-1.0.3-windows-x64`     | NSIS 安装 `.exe` 和 `.msi` | Windows x64                     | `windows-2022` |
| `Dotpet-1.0.3-linux-x64`       | `.deb` 和 `.AppImage`      | Ubuntu 22.04 及更新版本的 x64   | `ubuntu-22.04` |
| `Dotpet-1.0.3-macos-universal` | 通用 `.dmg`                | Intel x64 + Apple Silicon arm64 | `macos-15`     |

macOS 作业安装两个 Rust target，构建 `universal-apple-darwin`，使用不需要证书的 ad-hoc 本地签名。随后只读挂载最终 DMG，从应用的 `Info.plist` 读取可执行文件，核对应用标识和版本，再运行 `lipo` 与 `codesign` 检查两种架构和签名完整性。验证成功或失败都会卸载 DMG。Windows ARM 和 Linux ARM 当前不在构建矩阵中。

Tauri 在仅指定 `--bundles dmg` 时会删除临时的 `bundle/macos/*.app`。校验脚本直接检查 DMG 内部，不依赖这一临时目录，也不假定应用内部的二进制名称。

Actions artifact 保留 **30 天**；Release 里的安装包不会随 artifact 到期删除。Linux AppImage 解压后可能需要 `chmod +x Dotpet_*.AppImage`；部分桌面环境还需安装 FUSE 2，或以 `--appimage-extract-and-run` 参数启动。`.deb` 可通过 `sudo apt install ./Dotpet_*.deb` 安装系统依赖。AppImage 仍受宿主系统库与图形环境影响，不能等同于覆盖所有 Linux 发行版。

## 什么时候构建

| 触发方式       | 行为                                                   |
| -------------- | ------------------------------------------------------ |
| 推送 `v*` 标签 | 检查标签与版本号一致后构建三个平台，成功后发布 Release |
| 普通分支推送   | 不触发工作流                                           |
| Pull request   | 不触发工作流                                           |
| 手动运行       | 不提供手动触发入口                                     |

**Checks** 仅作为可复用工作流，由标签构建调用，执行格式、版本、前端构建、逻辑测试、CI 脚本测试及浏览器测试。标签构建不会被后续分支推送取消。每次打包会先清理恢复自缓存的旧安装包，保留已编译的 Rust 依赖。三个平台相互独立，一处失败不会中止其他平台，已成功的平台仍能下载产物。

## 更新版本

这些位置必须保持一致，工作流会在耗时的原生编译前检查：

- `package.json` 的 `version`。
- `package-lock.json` 的根版本与根包版本。
- `src-tauri/tauri.conf.json` 的 `version`。
- `src-tauri/Cargo.toml` 的 `[package].version`。
- `src-tauri/Cargo.lock` 中 `dotpet` 的版本。

修改源配置后，运行 `npm install --package-lock-only` 和 `cargo check --manifest-path src-tauri/Cargo.toml` 更新锁文件，再运行 `npm run check:version`。版本采用 `major.minor.patch` 数字格式；MSI 要求 major、minor 不超过 255，patch 不超过 65535。

例如版本为 `1.0.3` 时，标签应为 `v1.0.3`。`v1.0.4` 标签指向 `1.0.3` 代码会直接失败，避免发布名称与实际安装版本不同。

## Release 发布行为

只有检查和三个平台构建都成功，才执行 `Publish GitHub Release`。该作业下载**本次运行**的三个 artifacts，重新核对版本、target、commit、文件大小、SHA-256 和必需的五种安装包，再上传到对应标签的 Release：

- Windows NSIS `.exe`、Windows `.msi`、Ubuntu `.deb`、Linux `.AppImage`、macOS Universal `.dmg`。
- 一份合并的 `SHA256SUMS.txt`，覆盖全部五个安装包。
- 三份独立的 `build-info-windows-x64.json`、`build-info-linux-x64.json`、`build-info-macos-universal.json`。

先创建草稿、上传完整文件集，然后公开发布。构建或校验失败不会发布；上传失败会保留草稿，重跑失败作业可以补齐上传后继续发布。已公开的同标签 Release 在重跑时保持原样。后续改动应使用新版本与新标签。

## 下载校验与故障定位

工作流对每个平台的所有预期格式逐一检查。缺少 MSI、DEB 或 AppImage 之一都会让对应作业失败；也会拒绝空文件和版本不符的旧安装包，避免只上传了某一个文件却显示成功。

在 Linux 中可运行 `sha256sum -c SHA256SUMS.txt`，macOS 中可运行 `shasum -a 256 -c SHA256SUMS.txt`。Windows 可用 PowerShell 的 `Get-FileHash .\安装包.exe -Algorithm SHA256` 与校验文件对照。`build-info.json` 记录版本、平台、target、commit、运行链接及各文件哈希。

构建失败时，展开红色作业里的失败步骤：

- **Verify matching application versions**：修正版本号或标签。
- **Run native logic tests / Build platform installers**：查看编译或打包错误；不要删除锁文件来绕开问题。
- **Verify application inside the final macOS DMG**：检查 DMG 是否存在、内部应用的版本与标识、双架构及签名。不要用构建完成后已清理的临时 `.app` 路径验证。
- **Collect every required installer and calculate checksums**：检查日志指出的缺失格式、目标路径或旧版本文件。
- **Verify release contents and combine checksums**：检查缺失平台、commit 不匹配或校验失败。
- **Upload every asset before publishing the release**：检查仓库 Actions 权限与 GitHub API 返回；未完成上传时 Release 保持草稿。
- 浏览器测试失败会保留 `browser-test-failure` artifact，内有 Playwright trace，保留 7 天。

GitHub Actions 语法已在本地通过 actionlint 检查，安装包收集与版本脚本有独立测试：

```bash
npm run check:version
npm run test:ci
python3 -m unittest discover -s tests/ci -p 'test_*.py' -v
```

## 签名与权限

当前流程使用 GitHub 自动提供的 `GITHUB_TOKEN`。检查与构建作业保持 `contents: read`，只有 `Publish GitHub Release` 作业申请 `contents: write` 来上传和发布 Release；无需额外提供个人 token。若组织策略禁止写权限，发布作业会失败，需要仓库管理员允许工作流声明的权限。

这些安装包没有 Windows 开发者证书签名，也没有 Apple Developer ID 签名和公证。macOS 通用包的本地签名不等于 Apple 公证；正式向用户分发时应配置相应证书，避免系统出现未知发布者提示。签名配置请遵循 [Tauri Windows 签名文档](https://v2.tauri.app/distribute/sign/windows/) 和 [macOS 签名文档](https://v2.tauri.app/distribute/sign/macos/)。

## 本次验证（2026-12-03）

- 两个工作流通过 actionlint 语法与表达式检查。
- 1.0.3 新增 8 项 DMG 校验流程回归测试，覆盖临时 `.app` 已清理、可执行文件改名、缺失架构、签名失败、错误元数据、挂载点清理和过期/缺失 DMG。Linux 测试模拟 Apple 工具，不能代替 macOS 上的实际挂载、架构与签名验证。
- 1.0.1 的 15 项构建与发布脚本测试通过，新增完整三平台发布集、版本/commit 匹配、文件大小、SHA-256、缺失格式与非法文件名检查。
- 修复弹窗时序后，CI 模式下全部 16 项浏览器测试通过；三种关闭路径额外重复验证 24 次通过，均未启用失败重试。Release 发布尚待推送 `v1.0.1` 后由 GitHub 执行。
- 9 项版本和安装包脚本测试通过，覆盖三平台收集、缺失格式、空包、旧版本、错误标签、校验和与缓存清理。
- 原有 23 项逻辑测试、10 项浏览器测试及生产构建通过。
- 在本地 Ubuntu 26.04 使用明确的 `x86_64-unknown-linux-gnu` target 和锁文件构建了 DEB（约 2.13 MiB）与 AppImage（约 81.91 MiB）；按工作流使用的脚本收集后，两份文件的 SHA-256 校验通过。AppImage 在 Xvfb + Openbox 中成功启动。

本地测试产物位于 `artifacts/installers/linux-x64/`。本地构建环境不是工作流中的 Ubuntu 22.04，因此不能据此声称已验证旧版 Ubuntu 兼容性。

本地检查无法代替 GitHub 上的 Windows/macOS 实际运行；以对应标签的云端作业结果和 Release 产物为准。
