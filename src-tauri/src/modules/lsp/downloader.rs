// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{self, BufReader, Cursor, Read, Write};
use std::path::{Path, PathBuf};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LspInstalledInfo {
    pub id: String,
    pub installed: bool,
    pub path: Option<String>,
    pub size_bytes: Option<u64>,
    pub source: Option<String>,
    pub can_download: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum DownloadMethod {
    Archive {
        url: &'static str,
        single_file_name: Option<&'static str>,
    },
    Npm {
        packages: &'static str,
    },
}

const LUA_LS_VERSION: &str = "3.19.2";
const CLANGD_VERSION: &str = "23.1.0";

/// Normalizes a command name (e.g. `pyright-langserver`) or preset id to its
/// canonical preset id used as the storage directory name.
pub fn normalize_server_id(server_id: &str) -> &str {
    match server_id {
        "pyright-langserver" => "pyright",
        "typescript-language-server" => "typescript",
        "lua-language-server" => "lua-ls",
        "vscode-json-language-server" => "json-ls",
        "vscode-css-language-server" => "css-ls",
        "vscode-html-language-server" => "html-ls",
        "yaml-language-server" => "yaml-ls",
        "bash-language-server" => "bash-ls",
        "svelteserver" => "svelte-ls",
        "vue-language-server" => "vue-ls",
        "sourcekit-lsp" => "sourcekit",
        other => other,
    }
}

fn command_for_server(server_id: &str) -> &str {
    match normalize_server_id(server_id) {
        "typescript" => "typescript-language-server",
        "rust-analyzer" => "rust-analyzer",
        "pyright" => "pyright-langserver",
        "ruff" => "ruff",
        "gopls" => "gopls",
        "clangd" => "clangd",
        "zls" => "zls",
        "lua-ls" => "lua-language-server",
        "ruby-lsp" => "ruby-lsp",
        "intelephense" => "intelephense",
        "yaml-ls" => "yaml-language-server",
        "bash-ls" => "bash-language-server",
        "json-ls" => "vscode-json-language-server",
        "css-ls" => "vscode-css-language-server",
        "html-ls" => "vscode-html-language-server",
        "svelte-ls" => "svelteserver",
        "vue-ls" => "vue-language-server",
        "sourcekit" => "sourcekit-lsp",
        other => other,
    }
}

fn resolve_download_method(
    server_id: &str,
    os: &str,
    arch: &str,
) -> Result<DownloadMethod, String> {
    let id = normalize_server_id(server_id);
    match id {
        "rust-analyzer" => {
            let (url, single) = match (os, arch) {
                ("windows", "x86_64") => (
                    "https://github.com/rust-lang/rust-analyzer/releases/latest/download/rust-analyzer-x86_64-pc-windows-msvc.zip",
                    None,
                ),
                ("windows", "aarch64") => (
                    "https://github.com/rust-lang/rust-analyzer/releases/latest/download/rust-analyzer-aarch64-pc-windows-msvc.zip",
                    None,
                ),
                ("macos", "aarch64") => (
                    "https://github.com/rust-lang/rust-analyzer/releases/latest/download/rust-analyzer-aarch64-apple-darwin.gz",
                    Some("rust-analyzer"),
                ),
                ("macos", "x86_64") => (
                    "https://github.com/rust-lang/rust-analyzer/releases/latest/download/rust-analyzer-x86_64-apple-darwin.gz",
                    Some("rust-analyzer"),
                ),
                ("linux", "x86_64") => (
                    "https://github.com/rust-lang/rust-analyzer/releases/latest/download/rust-analyzer-x86_64-unknown-linux-gnu.gz",
                    Some("rust-analyzer"),
                ),
                ("linux", "aarch64") => (
                    "https://github.com/rust-lang/rust-analyzer/releases/latest/download/rust-analyzer-aarch64-unknown-linux-gnu.gz",
                    Some("rust-analyzer"),
                ),
                _ => {
                    return Err(format!(
                        "Direct download for rust-analyzer is not available on {os}/{arch}"
                    ))
                }
            };
            Ok(DownloadMethod::Archive {
                url,
                single_file_name: single,
            })
        }
        "ruff" => {
            let url = match (os, arch) {
                ("windows", "x86_64") => "https://github.com/astral-sh/ruff/releases/latest/download/ruff-x86_64-pc-windows-msvc.zip",
                ("windows", "aarch64") => "https://github.com/astral-sh/ruff/releases/latest/download/ruff-aarch64-pc-windows-msvc.zip",
                ("macos", "aarch64") => "https://github.com/astral-sh/ruff/releases/latest/download/ruff-aarch64-apple-darwin.tar.gz",
                ("macos", "x86_64") => "https://github.com/astral-sh/ruff/releases/latest/download/ruff-x86_64-apple-darwin.tar.gz",
                ("linux", "x86_64") => "https://github.com/astral-sh/ruff/releases/latest/download/ruff-x86_64-unknown-linux-gnu.tar.gz",
                ("linux", "aarch64") => "https://github.com/astral-sh/ruff/releases/latest/download/ruff-aarch64-unknown-linux-gnu.tar.gz",
                _ => {
                    return Err(format!(
                        "Direct download for ruff is not available on {os}/{arch}"
                    ))
                }
            };
            Ok(DownloadMethod::Archive {
                url,
                single_file_name: None,
            })
        }
        "zls" => {
            let url = match (os, arch) {
                ("windows", "x86_64") => "https://github.com/zigtools/zls/releases/latest/download/zls-x86_64-windows.zip",
                ("windows", "aarch64") => "https://github.com/zigtools/zls/releases/latest/download/zls-aarch64-windows.zip",
                ("macos", "aarch64") => "https://github.com/zigtools/zls/releases/latest/download/zls-aarch64-macos.tar.xz",
                ("macos", "x86_64") => "https://github.com/zigtools/zls/releases/latest/download/zls-x86_64-macos.tar.xz",
                ("linux", "x86_64") => "https://github.com/zigtools/zls/releases/latest/download/zls-x86_64-linux.tar.xz",
                ("linux", "aarch64") => "https://github.com/zigtools/zls/releases/latest/download/zls-aarch64-linux.tar.xz",
                _ => {
                    return Err(format!(
                        "Direct download for zls is not available on {os}/{arch}"
                    ))
                }
            };
            Ok(DownloadMethod::Archive {
                url,
                single_file_name: None,
            })
        }
        "lua-ls" => {
            let url = match (os, arch) {
                // LuaLS publishes win32-x64 (runs natively on x86_64 and via Prism on Win ARM64).
                ("windows", "x86_64" | "aarch64") => concat!(
                    "https://github.com/LuaLS/lua-language-server/releases/download/",
                    "3.19.2",
                    "/lua-language-server-",
                    "3.19.2",
                    "-win32-x64.zip"
                ),
                ("macos", "aarch64") => concat!(
                    "https://github.com/LuaLS/lua-language-server/releases/download/",
                    "3.19.2",
                    "/lua-language-server-",
                    "3.19.2",
                    "-darwin-arm64.tar.gz"
                ),
                ("macos", "x86_64") => concat!(
                    "https://github.com/LuaLS/lua-language-server/releases/download/",
                    "3.19.2",
                    "/lua-language-server-",
                    "3.19.2",
                    "-darwin-x64.tar.gz"
                ),
                ("linux", "x86_64") => concat!(
                    "https://github.com/LuaLS/lua-language-server/releases/download/",
                    "3.19.2",
                    "/lua-language-server-",
                    "3.19.2",
                    "-linux-x64.tar.gz"
                ),
                ("linux", "aarch64") => concat!(
                    "https://github.com/LuaLS/lua-language-server/releases/download/",
                    "3.19.2",
                    "/lua-language-server-",
                    "3.19.2",
                    "-linux-arm64.tar.gz"
                ),
                _ => {
                    return Err(format!(
                        "Direct download for lua-ls {LUA_LS_VERSION} is not available on {os}/{arch}"
                    ))
                }
            };
            Ok(DownloadMethod::Archive {
                url,
                single_file_name: None,
            })
        }
        "clangd" => {
            let url = match (os, arch) {
                ("windows", "x86_64" | "aarch64") => concat!(
                    "https://github.com/clangd/clangd/releases/download/",
                    "23.1.0",
                    "/clangd-windows-",
                    "23.1.0",
                    ".zip"
                ),
                ("macos", "aarch64" | "x86_64") => concat!(
                    "https://github.com/clangd/clangd/releases/download/",
                    "23.1.0",
                    "/clangd-mac-",
                    "23.1.0",
                    ".zip"
                ),
                ("linux", "x86_64") => concat!(
                    "https://github.com/clangd/clangd/releases/download/",
                    "23.1.0",
                    "/clangd-linux-",
                    "23.1.0",
                    ".zip"
                ),
                _ => {
                    return Err(format!(
                        "Direct download for clangd {CLANGD_VERSION} is not available on {os}/{arch}; install clangd via your package manager"
                    ))
                }
            };
            Ok(DownloadMethod::Archive {
                url,
                single_file_name: None,
            })
        }
        // NPM-based language servers
        "typescript" => Ok(DownloadMethod::Npm {
            packages: "typescript-language-server typescript",
        }),
        "pyright" => Ok(DownloadMethod::Npm {
            packages: "pyright",
        }),
        "json-ls" | "css-ls" | "html-ls" => Ok(DownloadMethod::Npm {
            packages: "vscode-langservers-extracted",
        }),
        "yaml-ls" => Ok(DownloadMethod::Npm {
            packages: "yaml-language-server",
        }),
        "bash-ls" => Ok(DownloadMethod::Npm {
            packages: "bash-language-server",
        }),
        "intelephense" => Ok(DownloadMethod::Npm {
            packages: "intelephense",
        }),
        "svelte-ls" => Ok(DownloadMethod::Npm {
            packages: "svelte-language-server",
        }),
        "vue-ls" => Ok(DownloadMethod::Npm {
            packages: "@vue/language-server",
        }),
        _ => Err(format!("Direct download is not configured for {server_id}")),
    }
}

pub fn supports_direct_download(server_id: &str) -> bool {
    resolve_download_method(server_id, std::env::consts::OS, std::env::consts::ARCH).is_ok()
}

pub fn lsp_storage_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("failed to get app data dir: {e}"))?;
    let dir = app_dir.join("lsp");
    fs::create_dir_all(&dir).map_err(|e| format!("failed to create lsp dir: {e}"))?;
    Ok(dir)
}

pub fn find_downloaded_executable(app: &AppHandle, server_id: &str) -> Option<PathBuf> {
    let resolved_id = normalize_server_id(server_id);
    let base = lsp_storage_dir(app).ok()?.join(resolved_id);
    find_downloaded_executable_in_dir(&base, resolved_id, cfg!(windows))
}

fn find_downloaded_executable_in_dir(
    base: &Path,
    server_id: &str,
    is_windows: bool,
) -> Option<PathBuf> {
    if !base.exists() {
        return None;
    }

    let resolved_id = normalize_server_id(server_id);

    // Direct relative paths checked in order, filtered by host OS convention so
    // Windows picks `.cmd`/`.exe` over extensionless Unix shims, and Unix never
    // picks `.cmd`/`.exe`.
    let (direct_candidates, recursive_names): (&[&str], &[&str]) = match resolved_id {
        "rust-analyzer" => (
            if is_windows {
                &["rust-analyzer.exe"]
            } else {
                &["rust-analyzer"]
            },
            if is_windows {
                &["rust-analyzer.exe"]
            } else {
                &["rust-analyzer"]
            },
        ),
        "ruff" => (
            if is_windows {
                &["ruff.exe"]
            } else {
                &["ruff"]
            },
            if is_windows {
                &["ruff.exe"]
            } else {
                &["ruff"]
            },
        ),
        "zls" => (
            if is_windows { &["zls.exe"] } else { &["zls"] },
            if is_windows { &["zls.exe"] } else { &["zls"] },
        ),
        "lua-ls" => (
            if is_windows {
                &["bin/lua-language-server.exe", "lua-language-server.exe"]
            } else {
                &["bin/lua-language-server", "lua-language-server"]
            },
            if is_windows {
                &["lua-language-server.exe"]
            } else {
                &["lua-language-server"]
            },
        ),
        "clangd" => (
            if is_windows {
                &["bin/clangd.exe", "clangd.exe"]
            } else {
                &["bin/clangd", "clangd"]
            },
            if is_windows {
                &["clangd.exe"]
            } else {
                &["clangd"]
            },
        ),
        "typescript" => (
            if is_windows {
                &["node_modules/.bin/typescript-language-server.cmd"]
            } else {
                &["node_modules/.bin/typescript-language-server"]
            },
            &[],
        ),
        "pyright" => (
            if is_windows {
                &["node_modules/.bin/pyright-langserver.cmd"]
            } else {
                &["node_modules/.bin/pyright-langserver"]
            },
            &[],
        ),
        "json-ls" => (
            if is_windows {
                &["node_modules/.bin/vscode-json-language-server.cmd"]
            } else {
                &["node_modules/.bin/vscode-json-language-server"]
            },
            &[],
        ),
        "css-ls" => (
            if is_windows {
                &["node_modules/.bin/vscode-css-language-server.cmd"]
            } else {
                &["node_modules/.bin/vscode-css-language-server"]
            },
            &[],
        ),
        "html-ls" => (
            if is_windows {
                &["node_modules/.bin/vscode-html-language-server.cmd"]
            } else {
                &["node_modules/.bin/vscode-html-language-server"]
            },
            &[],
        ),
        "yaml-ls" => (
            if is_windows {
                &["node_modules/.bin/yaml-language-server.cmd"]
            } else {
                &["node_modules/.bin/yaml-language-server"]
            },
            &[],
        ),
        "bash-ls" => (
            if is_windows {
                &["node_modules/.bin/bash-language-server.cmd"]
            } else {
                &["node_modules/.bin/bash-language-server"]
            },
            &[],
        ),
        "intelephense" => (
            if is_windows {
                &["node_modules/.bin/intelephense.cmd"]
            } else {
                &["node_modules/.bin/intelephense"]
            },
            &[],
        ),
        "svelte-ls" => (
            if is_windows {
                &["node_modules/.bin/svelteserver.cmd"]
            } else {
                &["node_modules/.bin/svelteserver"]
            },
            &[],
        ),
        "vue-ls" => (
            if is_windows {
                &["node_modules/.bin/vue-language-server.cmd"]
            } else {
                &["node_modules/.bin/vue-language-server"]
            },
            &[],
        ),
        _ => return None,
    };

    for rel in direct_candidates {
        let p = base.join(rel);
        if p.is_file() {
            return Some(p);
        }
    }

    if !recursive_names.is_empty() {
        return walk_find_exact_exe(base, recursive_names);
    }

    None
}

fn walk_find_exact_exe(dir: &Path, expected_names: &[&str]) -> Option<PathBuf> {
    let entries = fs::read_dir(dir).ok()?;
    let mut subdirs = Vec::new();
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            subdirs.push(p);
        } else if p.is_file() {
            if let Some(fname) = p.file_name().and_then(|n| n.to_str()) {
                if expected_names.iter().any(|expected| {
                    if cfg!(windows) {
                        fname.eq_ignore_ascii_case(expected)
                    } else {
                        fname == *expected
                    }
                }) {
                    return Some(p);
                }
            }
        }
    }
    for sub in subdirs {
        if let Some(found) = walk_find_exact_exe(&sub, expected_names) {
            return Some(found);
        }
    }
    None
}

fn dir_size(path: &Path) -> u64 {
    let mut size = 0;
    if path.is_file() {
        return fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    }
    if let Ok(entries) = fs::read_dir(path) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                size += dir_size(&p);
            } else {
                size += fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
            }
        }
    }
    size
}

pub async fn get_installed_info(app: &AppHandle, server_id: &str) -> LspInstalledInfo {
    let can_download = supports_direct_download(server_id);
    if let Some(exe_path) = find_downloaded_executable(app, server_id) {
        let resolved_id = normalize_server_id(server_id);
        let size = lsp_storage_dir(app)
            .ok()
            .map(|d| dir_size(&d.join(resolved_id)))
            .unwrap_or(0);
        return LspInstalledInfo {
            id: server_id.to_string(),
            installed: true,
            path: Some(exe_path.to_string_lossy().into_owned()),
            size_bytes: Some(size),
            source: Some("downloaded".to_string()),
            can_download,
        };
    }

    let command = command_for_server(server_id).to_string();
    let system_path = tauri::async_runtime::spawn_blocking(move || super::env::resolve_binary(&command))
        .await
        .ok()
        .flatten();

    if let Some(exe_path) = system_path {
        return LspInstalledInfo {
            id: server_id.to_string(),
            installed: true,
            path: Some(exe_path.to_string_lossy().into_owned()),
            size_bytes: None,
            source: Some("system".to_string()),
            can_download,
        };
    }

    LspInstalledInfo {
        id: server_id.to_string(),
        installed: false,
        path: None,
        size_bytes: None,
        source: None,
        can_download,
    }
}

pub async fn get_all_installed_statuses(app: &AppHandle) -> HashMap<String, LspInstalledInfo> {
    let server_ids = vec![
        "typescript",
        "rust-analyzer",
        "pyright",
        "ruff",
        "gopls",
        "clangd",
        "zls",
        "lua-ls",
        "ruby-lsp",
        "intelephense",
        "yaml-ls",
        "bash-ls",
        "json-ls",
        "css-ls",
        "html-ls",
        "svelte-ls",
        "vue-ls",
        "sourcekit",
    ];

    let mut map = HashMap::new();
    for id in server_ids {
        map.insert(id.to_string(), get_installed_info(app, id).await);
    }
    map
}

pub async fn download_lsp_server(app: AppHandle, server_id: String) -> Result<LspInstalledInfo, String> {
    let resolved_id = normalize_server_id(&server_id).to_string();
    let method = resolve_download_method(&resolved_id, std::env::consts::OS, std::env::consts::ARCH)?;

    let dest_dir = lsp_storage_dir(&app)?.join(&resolved_id);
    if dest_dir.exists() {
        let _ = fs::remove_dir_all(&dest_dir);
    }
    fs::create_dir_all(&dest_dir).map_err(|e| format!("failed to create dir: {e}"))?;

    let result = match method {
        DownloadMethod::Archive {
            url,
            single_file_name,
        } => {
            download_and_extract_archive(url, single_file_name, &dest_dir).await
        }
        DownloadMethod::Npm { packages } => install_npm_package(&dest_dir, packages).await,
    };

    if let Err(err) = result {
        let _ = fs::remove_dir_all(&dest_dir);
        return Err(err);
    }

    #[cfg(unix)]
    if let Some(exe_path) = find_downloaded_executable(&app, &resolved_id) {
        ensure_unix_executable(&exe_path);
    }

    let info = get_installed_info(&app, &server_id).await;
    if !info.installed || info.source.as_deref() != Some("downloaded") {
        return Err(format!(
            "Downloaded {server_id}, but executable could not be located in {}",
            dest_dir.display()
        ));
    }
    Ok(info)
}

#[cfg(unix)]
fn ensure_unix_executable(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    if let Ok(meta) = fs::metadata(path) {
        let mode = meta.permissions().mode();
        if mode & 0o111 == 0 {
            let _ = fs::set_permissions(path, fs::Permissions::from_mode(mode | 0o755));
        }
    }
}

pub async fn delete_lsp_server(app: AppHandle, server_id: String) -> Result<(), String> {
    let resolved_id = normalize_server_id(&server_id);
    let dest_dir = lsp_storage_dir(&app)?.join(resolved_id);
    if dest_dir.exists() {
        fs::remove_dir_all(&dest_dir).map_err(|e| format!("failed to remove dir: {e}"))?;
    }
    Ok(())
}

async fn download_and_extract_archive(
    url: &str,
    single_file_name: Option<&str>,
    dest_dir: &Path,
) -> Result<(), String> {
    let client = reqwest::Client::builder()
        .user_agent("Terax-LSP-Downloader")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("failed to download from {url}: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("download failed with status {}", resp.status()));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("failed to read response bytes: {e}"))?;

    let url_owned = url.to_string();
    let single_owned = single_file_name.map(str::to_string);
    let dest_owned = dest_dir.to_path_buf();

    tauri::async_runtime::spawn_blocking(move || {
        extract_archive_bytes(&bytes, &url_owned, single_owned.as_deref(), &dest_owned)
    })
    .await
    .map_err(|e| e.to_string())?
}

fn extract_archive_bytes(
    bytes: &[u8],
    url: &str,
    single_file_name: Option<&str>,
    dest_dir: &Path,
) -> Result<(), String> {
    let url_lower = url.to_lowercase();
    if url_lower.ends_with(".zip") {
        let cursor = Cursor::new(bytes);
        let mut archive =
            zip::ZipArchive::new(cursor).map_err(|e| format!("zip read error: {e}"))?;
        for i in 0..archive.len() {
            let mut file = archive
                .by_index(i)
                .map_err(|e| format!("zip file error: {e}"))?;
            let outpath = match file.enclosed_name() {
                Some(path) => dest_dir.join(path),
                None => continue,
            };
            if file.is_dir() {
                fs::create_dir_all(&outpath).map_err(|e| format!("mkdir error: {e}"))?;
            } else {
                if let Some(p) = outpath.parent() {
                    if !p.exists() {
                        fs::create_dir_all(p).map_err(|e| format!("mkdir parent error: {e}"))?;
                    }
                }
                let mut outfile =
                    File::create(&outpath).map_err(|e| format!("file create error: {e}"))?;
                io::copy(&mut file, &mut outfile)
                    .map_err(|e| format!("file copy error: {e}"))?;
            }
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                if let Some(mode) = file.unix_mode() {
                    let _ = fs::set_permissions(&outpath, fs::Permissions::from_mode(mode));
                }
            }
        }
    } else if url_lower.ends_with(".tar.gz") || url_lower.ends_with(".tgz") {
        use flate2::read::GzDecoder;
        let decoder = GzDecoder::new(bytes);
        let mut archive = tar::Archive::new(decoder);
        archive.set_preserve_permissions(true);
        archive
            .unpack(dest_dir)
            .map_err(|e| format!("tar unpack error: {e}"))?;
    } else if url_lower.ends_with(".tar.xz") || url_lower.ends_with(".txz") {
        let mut reader = BufReader::new(Cursor::new(bytes));
        let mut tar_bytes = Vec::new();
        lzma_rs::xz_decompress(&mut reader, &mut tar_bytes)
            .map_err(|e| format!("xz decode error: {e}"))?;
        let mut archive = tar::Archive::new(Cursor::new(tar_bytes));
        archive.set_preserve_permissions(true);
        archive
            .unpack(dest_dir)
            .map_err(|e| format!("tar.xz unpack error: {e}"))?;
    } else if url_lower.ends_with(".gz") {
        use flate2::read::GzDecoder;
        let mut decoder = GzDecoder::new(bytes);
        let mut out_bytes = Vec::new();
        decoder
            .read_to_end(&mut out_bytes)
            .map_err(|e| format!("gz decode error: {e}"))?;
        let base_name = single_file_name.unwrap_or("server");
        let exe_name = if cfg!(windows) && !base_name.ends_with(".exe") {
            format!("{base_name}.exe")
        } else {
            base_name.to_string()
        };
        let out_path = dest_dir.join(exe_name);
        let mut file = File::create(&out_path).map_err(|e| format!("create exe error: {e}"))?;
        file.write_all(&out_bytes)
            .map_err(|e| format!("write exe error: {e}"))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&out_path, fs::Permissions::from_mode(0o755));
        }
    } else {
        return Err(format!("unsupported archive format for {url}"));
    }

    Ok(())
}

async fn install_npm_package(dest_dir: &Path, packages: &str) -> Result<(), String> {
    let dest_str = dest_dir.to_string_lossy().to_string();
    let packages_str = packages.to_string();
    tauri::async_runtime::spawn_blocking(move || {
        let npm_name = if cfg!(windows) { "npm.cmd" } else { "npm" };
        let npm_bin = super::env::resolve_binary(npm_name).unwrap_or_else(|| PathBuf::from(npm_name));
        let mut cmd = std::process::Command::new(&npm_bin);
        cmd.envs(super::env::server_env_overlay());
        crate::modules::proc::hide_console(&mut cmd);
        cmd.args(["install", "--prefix", &dest_str, "--no-audit", "--no-fund"]);
        for p in packages_str.split_whitespace() {
            cmd.arg(p);
        }
        cmd.stdout(std::process::Stdio::null());
        cmd.stderr(std::process::Stdio::piped());

        let output = cmd.output().map_err(|e| {
            format!("failed to execute npm (ensure Node.js and npm are installed): {e}")
        })?;

        if !output.status.success() {
            let err = String::from_utf8_lossy(&output.stderr);
            return Err(format!("npm install failed: {err}"));
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::write::GzEncoder;
    use flate2::Compression;

    #[test]
    fn resolves_multiplatform_and_multiarch_archive_urls() {
        for os in ["windows", "macos", "linux"] {
            for arch in ["x86_64", "aarch64"] {
                for id in ["rust-analyzer", "ruff", "zls", "lua-ls"] {
                    let res = resolve_download_method(id, os, arch);
                    assert!(res.is_ok(), "missing {id} for {os}/{arch}: {res:?}");
                }
            }
        }

        // Verify distinct arch-specific URLs for macOS and Linux
        assert_ne!(
            resolve_download_method("rust-analyzer", "macos", "aarch64"),
            resolve_download_method("rust-analyzer", "macos", "x86_64"),
        );
        assert_ne!(
            resolve_download_method("ruff", "linux", "x86_64"),
            resolve_download_method("ruff", "linux", "aarch64"),
        );
        assert_ne!(
            resolve_download_method("zls", "macos", "aarch64"),
            resolve_download_method("zls", "macos", "x86_64"),
        );
        assert_ne!(
            resolve_download_method("lua-ls", "linux", "x86_64"),
            resolve_download_method("lua-ls", "linux", "aarch64"),
        );

        // clangd supports Windows, macOS, and Linux x86_64; Linux aarch64 has no upstream binary
        assert!(resolve_download_method("clangd", "macos", "aarch64").is_ok());
        assert!(resolve_download_method("clangd", "macos", "x86_64").is_ok());
        assert!(resolve_download_method("clangd", "linux", "x86_64").is_ok());
        assert!(resolve_download_method("clangd", "linux", "aarch64").is_err());

        // Manual-only presets return an error
        for manual in ["gopls", "ruby-lsp", "sourcekit"] {
            assert!(resolve_download_method(manual, "macos", "aarch64").is_err());
        }
    }

    #[test]
    fn resolves_command_aliases_to_exact_binaries_not_readme() {
        let tmp = tempfile::tempdir().unwrap();

        // Simulate clangd extracted into nested dir alongside README
        let clangd_dir = tmp.path().join("clangd");
        fs::create_dir_all(clangd_dir.join("clangd_23.1.0").join("bin")).unwrap();
        fs::write(clangd_dir.join("README"), "readme").unwrap();
        fs::write(
            clangd_dir.join("clangd_23.1.0").join("bin").join("clangd"),
            "bin",
        )
        .unwrap();
        let found_unix = find_downloaded_executable_in_dir(&clangd_dir, "clangd", false).unwrap();
        assert_eq!(found_unix.file_name().unwrap(), "clangd");

        // Simulate vscode-langservers-extracted where all 3 bins exist
        let css_dir = tmp.path().join("css-ls");
        let bin_dir = css_dir.join("node_modules").join(".bin");
        fs::create_dir_all(&bin_dir).unwrap();
        fs::write(bin_dir.join("vscode-json-language-server"), "").unwrap();
        fs::write(bin_dir.join("vscode-css-language-server"), "").unwrap();
        fs::write(bin_dir.join("vscode-html-language-server"), "").unwrap();
        let found_css =
            find_downloaded_executable_in_dir(&css_dir, "vscode-css-language-server", false)
                .unwrap();
        assert_eq!(
            found_css.file_name().unwrap(),
            "vscode-css-language-server"
        );

        // Simulate command alias for pyright on Windows vs Unix
        let py_dir = tmp.path().join("pyright");
        let py_bin = py_dir.join("node_modules").join(".bin");
        fs::create_dir_all(&py_bin).unwrap();
        fs::write(py_bin.join("pyright-langserver"), "").unwrap();
        fs::write(py_bin.join("pyright-langserver.cmd"), "").unwrap();
        let found_win =
            find_downloaded_executable_in_dir(&py_dir, "pyright-langserver", true).unwrap();
        assert_eq!(found_win.file_name().unwrap(), "pyright-langserver.cmd");
        let found_mac =
            find_downloaded_executable_in_dir(&py_dir, "pyright-langserver", false).unwrap();
        assert_eq!(found_mac.file_name().unwrap(), "pyright-langserver");
    }

    #[test]
    fn extracts_tar_xz_archive() {
        let mut tar_buf = Vec::new();
        {
            let mut builder = tar::Builder::new(&mut tar_buf);
            let payload = b"#!/bin/sh\necho zls\n";
            let mut header = tar::Header::new_gnu();
            header.set_size(payload.len() as u64);
            header.set_mode(0o755);
            header.set_cksum();
            builder.append_data(&mut header, "zls", &payload[..]).unwrap();
            builder.finish().unwrap();
        }

        let mut xz_buf = Vec::new();
        {
            let mut reader = Cursor::new(&tar_buf);
            lzma_rs::xz_compress(&mut reader, &mut xz_buf).unwrap();
        }

        let tmp = tempfile::tempdir().unwrap();
        extract_archive_bytes(
            &xz_buf,
            "https://example.com/zls-aarch64-macos.tar.xz",
            None,
            tmp.path(),
        )
        .unwrap();

        let extracted = tmp.path().join("zls");
        assert!(extracted.is_file());
        assert_eq!(fs::read(&extracted).unwrap(), b"#!/bin/sh\necho zls\n");
    }

    #[test]
    fn extracts_single_gz_binary() {
        let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(b"rust-analyzer-bin").unwrap();
        let gz_bytes = encoder.finish().unwrap();

        let tmp = tempfile::tempdir().unwrap();
        extract_archive_bytes(
            &gz_bytes,
            "https://example.com/rust-analyzer-aarch64-apple-darwin.gz",
            Some("rust-analyzer"),
            tmp.path(),
        )
        .unwrap();

        let expected_name = if cfg!(windows) {
            "rust-analyzer.exe"
        } else {
            "rust-analyzer"
        };
        let extracted = tmp.path().join(expected_name);
        assert!(extracted.is_file());
        assert_eq!(fs::read(&extracted).unwrap(), b"rust-analyzer-bin");
    }
}
