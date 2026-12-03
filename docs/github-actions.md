# 用 GitHub Actions 构建安装包

工作流文件：[Build installers](../.github/workflows/build-installers.yml)。不需要在自己的电脑上安装 Windows、macOS 或 Rust；三个系统由 GitHub 托管的 runner 构建。

## 第一次使用

1. 将项目代码、`package-lock.json`、`src-tauri/Cargo.lock` 和 `.github/workflows/` 提交并推送到 GitHub 仓库的默认分支。`node_modules/`、`dist/`、`src-tauri/target/` 与本地安装包不需要提交。
2. 进入仓库的 **Actions** 页。如果 GitHub 提示开启 Actions，启用仓库工作流。
3. 选择 **Build installers → Run workflow → Run workflow**。手动触发入口要求该工作流已经在默认分支上。
4. 等待检查和三个平台的构建完成，在该次运行页面的 **Artifacts** 区域下载对应 ZIP。
5. 解压 ZIP，使用里面的安装包。每份 ZIP 同时包含 `SHA256SUMS.txt` 和 `build-info.json`。

该项目的仓库入口：<https://github.com/xushujin/dotpet/actions/workflows/build-installers.yml>。

## 会产出什么

以当前版本 `0.1.2` 为例：

| Artifact 名称                  | 安装包                     | 支持的架构                      | 构建机器       |
| ------------------------------ | -------------------------- | ------------------------------- | -------------- |
| `Dotpet-0.1.2-windows-x64`     | NSIS 安装 `.exe` 和 `.msi` | Windows x64                     | `windows-2022` |
| `Dotpet-0.1.2-linux-x64`       | `.deb` 和 `.AppImage`      | Ubuntu 22.04 及更新版本的 x64   | `ubuntu-22.04` |
| `Dotpet-0.1.2-macos-universal` | 通用 `.dmg`                | Intel x64 + Apple Silicon arm64 | `macos-15`     |

macOS 作业安装两个 Rust target，构建 `universal-apple-darwin`，使用不需要证书的 ad-hoc 本地签名，再用 `lipo` 和 `codesign` 检查两种架构与签名完整性。Windows ARM 和 Linux ARM 当前不在构建矩阵中。

安装包保留 **30 天**。Linux AppImage 解压后可能需要 `chmod +x Dotpet_*.AppImage`；部分桌面环境还需安装 FUSE 2，或以 `--appimage-extract-and-run` 参数启动。`.deb` 可通过 `sudo apt install ./Dotpet_*.deb` 安装系统依赖。AppImage 仍受宿主系统库与图形环境影响，不能等同于覆盖所有 Linux 发行版。

## 什么时候构建

| 触发方式                                | 行为                                                                     |
| --------------------------------------- | ------------------------------------------------------------------------ |
| Actions 中手动运行 **Build installers** | 检查通过后构建三个平台                                                   |
| 推送到 `main` 或 `master`               | 自动检查并构建三个平台                                                   |
| 推送 `v*` 标签                          | 检查标签与版本号一致后构建三个平台                                       |
| Pull request                            | 运行 **Checks**：格式、版本、前端构建、逻辑测试、CI 脚本测试及浏览器测试 |

同一分支再次推送会取消过时的安装包构建；标签构建不会因此取消。每次打包会先清理恢复自缓存的旧安装包，保留已编译的 Rust 依赖。三个平台相互独立，一处失败不会中止其他平台，已成功的平台仍能下载产物。

## 更新版本

这些位置必须保持一致，工作流会在耗时的原生编译前检查：

- `package.json` 的 `version`。
- `package-lock.json` 的根版本与根包版本。
- `src-tauri/tauri.conf.json` 的 `version`。
- `src-tauri/Cargo.toml` 的 `[package].version`。
- `src-tauri/Cargo.lock` 中 `dotpet` 的版本。

修改源配置后，运行 `npm install --package-lock-only` 和 `cargo check --manifest-path src-tauri/Cargo.toml` 更新锁文件，再运行 `npm run check:version`。版本采用 `major.minor.patch` 数字格式；MSI 要求 major、minor 不超过 255，patch 不超过 65535。

例如版本为 `0.1.2` 时，标签应为 `v0.1.2`。`v0.1.3` 标签指向 `0.1.2` 代码会直接失败，避免发布名称与实际安装版本不同。

## 下载校验与故障定位

工作流对每个平台的所有预期格式逐一检查。缺少 MSI、DEB 或 AppImage 之一都会让对应作业失败；也会拒绝空文件和版本不符的旧安装包，避免只上传了某一个文件却显示成功。

在 Linux 中可运行 `sha256sum -c SHA256SUMS.txt`，macOS 中可运行 `shasum -a 256 -c SHA256SUMS.txt`。Windows 可用 PowerShell 的 `Get-FileHash .\安装包.exe -Algorithm SHA256` 与校验文件对照。`build-info.json` 记录版本、平台、target、commit、运行链接及各文件哈希。

构建失败时，展开红色作业里的失败步骤：

- **Verify matching application versions**：修正版本号或标签。
- **Run native logic tests / Build platform installers**：查看编译或打包错误；不要删除锁文件来绕开问题。
- **Collect every required installer and calculate checksums**：检查日志指出的缺失格式、目标路径或旧版本文件。
- 浏览器测试失败会保留 `browser-test-failure` artifact，内有 Playwright trace，保留 7 天。

GitHub Actions 语法已在本地通过 actionlint 检查，安装包收集与版本脚本有独立测试：

```bash
npm run check:version
npm run test:ci
```

## 签名与权限

当前流程只需要 GitHub 自动提供的 `GITHUB_TOKEN`，仓库内容权限为只读，无需另外配置 token 或证书才能生成测试安装包。它上传 Actions artifacts，不会创建 GitHub Release。

这些安装包没有 Windows 开发者证书签名，也没有 Apple Developer ID 签名和公证。macOS 通用包的本地签名不等于 Apple 公证；正式向用户分发时应配置相应证书，避免系统出现未知发布者提示。签名配置请遵循 [Tauri Windows 签名文档](https://v2.tauri.app/distribute/sign/windows/) 和 [macOS 签名文档](https://v2.tauri.app/distribute/sign/macos/)。

## 本次验证（2026-12-03）

- 两个工作流通过 actionlint 语法与表达式检查。
- 9 项版本和安装包脚本测试通过，覆盖三平台收集、缺失格式、空包、旧版本、错误标签、校验和与缓存清理。
- 原有 23 项逻辑测试、10 项浏览器测试及生产构建通过。
- 在本地 Ubuntu 26.04 使用明确的 `x86_64-unknown-linux-gnu` target 和锁文件构建了 DEB（约 2.13 MiB）与 AppImage（约 81.91 MiB）；按工作流使用的脚本收集后，两份文件的 SHA-256 校验通过。AppImage 在 Xvfb + Openbox 中成功启动。

本地测试产物位于 `artifacts/installers/linux-x64/`。本地构建环境不是工作流中的 Ubuntu 22.04，因此不能据此声称已验证旧版 Ubuntu 兼容性。

本地检查无法代替 GitHub 上的 Windows/macOS 实际运行；当前尚未推送并触发云端工作流，首次推送后，以三个平台作业的结果和产物为准。
