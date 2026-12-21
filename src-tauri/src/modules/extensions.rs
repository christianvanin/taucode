// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::Read;
use std::path::{Component, Path, PathBuf};
use tauri::{AppHandle, Emitter};

pub const EXTENSION_MANIFEST_FILENAME: &str = "taucode-extension.json";
pub const EXTENSIONS_STATE_FILENAME: &str = "extensions.state.json";

const MAX_EXTENSION_DOWNLOAD_BYTES: u64 = 100 * 1024 * 1024; // 100 MiB
const MAX_EXTENSION_EXTRACTED_BYTES: u64 = 250 * 1024 * 1024; // 250 MiB
const MAX_EXTENSION_ARCHIVE_FILES: usize = 5_000;

/// Valida che un identificatore (extension id, skill name) sia un singolo segmento sicuro senza path traversal.
fn validate_safe_id(id: &str, label: &str) -> Result<(), String> {
    if id.is_empty() || id.len() > 128 {
        return Err(format!("{} non valido: lunghezza fuori intervallo (1..=128).", label));
    }
    if id.starts_with('.') || id.ends_with('.') || id.contains("..") {
        return Err(format!("{} non valido: '{}' contiene sequenze di percorso non consentite.", label, id));
    }
    if !id
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-'))
    {
        return Err(format!(
            "{} non valido: '{}' può contenere solo lettere ASCII, cifre, '.', '_' o '-'.",
            label, id
        ));
    }
    Ok(())
}

/// Risolve un percorso relativo garantendo che resti confinato all'interno di `base_dir` (blocca `..` e path assoluti).
fn resolve_contained_path(base_dir: &Path, rel: &str) -> Option<PathBuf> {
    let trimmed = rel.trim();
    if trimmed.is_empty() {
        return None;
    }
    let normalized = trimmed.replace('\\', "/");
    let rel_path = Path::new(&normalized);
    if rel_path.is_absolute() {
        return None;
    }
    let mut has_normal = false;
    for comp in rel_path.components() {
        match comp {
            Component::Normal(_) => has_normal = true,
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => return None,
        }
    }
    if !has_normal {
        return None;
    }
    Some(base_dir.join(rel_path))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionTabContribution {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(rename = "renderType")]
    pub render_type: String, // "webview" | "esm" | "custom-editor"
    #[serde(default)]
    pub entry: Option<String>,
    #[serde(rename = "fileExtensions", default)]
    pub file_extensions: Vec<String>,
    #[serde(default)]
    pub singleton: Option<bool>,
    #[serde(rename = "showInNewTabMenu", default)]
    pub show_in_new_tab_menu: Option<bool>,
    #[serde(rename = "showInSettings", default)]
    pub show_in_settings: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionSettingsContribution {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(rename = "renderType", default = "default_render_type_declarative")]
    pub render_type: String, // "declarative" | "custom"
    #[serde(default)]
    pub schema: Option<serde_json::Value>,
    #[serde(default)]
    pub entry: Option<String>,
}

fn default_render_type_declarative() -> String {
    "declarative".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionSkillContribution {
    pub name: String,
    pub path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionMcpServerContribution {
    pub command: String,
    #[serde(default)]
    pub args: Vec<String>,
    #[serde(default)]
    pub env: Option<HashMap<String, String>>,
    #[serde(default)]
    pub url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionCommandContribution {
    pub id: String,
    pub title: String,
    pub action: String,
    #[serde(default)]
    pub icon: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionOverlayContribution {
    pub id: String,
    #[serde(default)]
    pub title: Option<String>,
    pub placement: String, // "background" | "drawer-right" | "drawer-left" | "floating"
    pub entry: String,
    #[serde(rename = "defaultVisible", default)]
    pub default_visible: Option<bool>,
    #[serde(default)]
    pub width: Option<u32>,
    #[serde(default)]
    pub height: Option<u32>,
    #[serde(rename = "zIndex", default)]
    pub z_index: Option<i32>,
    #[serde(rename = "pointerEvents", default)]
    pub pointer_events: Option<String>, // "none" | "auto"
    #[serde(default)]
    pub shortcut: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionHeaderActionContribution {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub tooltip: Option<String>,
    #[serde(default)]
    pub icon: Option<String>,
    pub action: String,
    #[serde(rename = "toggleOverlay", default)]
    pub toggle_overlay: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionContextMenuContribution {
    pub id: String,
    pub title: String,
    #[serde(rename = "titleI18n", default)]
    pub title_i18n: Option<HashMap<String, String>>,
    #[serde(default)]
    pub icon: Option<String>,
    /// "file" | "dir" | "any" (default "file")
    #[serde(default)]
    pub target: Option<String>,
    #[serde(rename = "fileExtensions", default)]
    pub file_extensions: Vec<String>,
    pub action: String,
    #[serde(default)]
    pub params: Option<serde_json::Value>,
    #[serde(default)]
    pub submenu: Option<String>,
    #[serde(rename = "submenuI18n", default)]
    pub submenu_i18n: Option<HashMap<String, String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExtensionContributes {
    #[serde(default)]
    pub tabs: Vec<ExtensionTabContribution>,
    #[serde(default)]
    pub settings: Vec<ExtensionSettingsContribution>,
    #[serde(default)]
    pub skills: Vec<ExtensionSkillContribution>,
    #[serde(default, rename = "mcpServers")]
    pub mcp_servers: HashMap<String, ExtensionMcpServerContribution>,
    #[serde(default)]
    pub commands: Vec<ExtensionCommandContribution>,
    #[serde(default)]
    pub overlays: Vec<ExtensionOverlayContribution>,
    #[serde(default, rename = "headerActions")]
    pub header_actions: Vec<ExtensionHeaderActionContribution>,
    #[serde(default, rename = "contextMenus")]
    pub context_menus: Vec<ExtensionContextMenuContribution>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ExtensionIconManifest {
    Single(String),
    Themed {
        #[serde(default)]
        light: Option<String>,
        #[serde(default)]
        dark: Option<String>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    #[serde(rename = "displayName", default)]
    pub display_name: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub author: Option<String>,
    #[serde(default)]
    pub icon: Option<ExtensionIconManifest>,
    #[serde(rename = "iconLight", default)]
    pub icon_light: Option<String>,
    #[serde(rename = "iconDark", default)]
    pub icon_dark: Option<String>,
    #[serde(default)]
    pub homepage: Option<String>,
    #[serde(rename = "displayNameI18n", default)]
    pub display_name_i18n: Option<HashMap<String, String>>,
    #[serde(rename = "descriptionI18n", default)]
    pub description_i18n: Option<HashMap<String, String>>,
    #[serde(rename = "minTaucodeVersion", default)]
    pub min_taucode_version: Option<String>,
    #[serde(default)]
    pub contributes: ExtensionContributes,
}

impl ExtensionManifest {
    pub fn resolve_icons(&self, base_dir: &Path) -> (Option<String>, Option<String>, Option<String>) {
        let mut light_rel = self.icon_light.clone();
        let mut dark_rel = self.icon_dark.clone();
        let mut default_rel: Option<String> = None;

        if let Some(ref icon_spec) = self.icon {
            match icon_spec {
                ExtensionIconManifest::Single(s) => {
                    default_rel = Some(s.clone());
                    if light_rel.is_none() {
                        light_rel = Some(s.clone());
                    }
                    if dark_rel.is_none() {
                        dark_rel = Some(s.clone());
                    }
                }
                ExtensionIconManifest::Themed { light, dark } => {
                    if light_rel.is_none() {
                        light_rel = light.clone();
                    }
                    if dark_rel.is_none() {
                        dark_rel = dark.clone();
                    }
                    if default_rel.is_none() {
                        default_rel = dark.clone().or_else(|| light.clone());
                    }
                }
            }
        }

        if default_rel.is_none() {
            default_rel = dark_rel.clone().or_else(|| light_rel.clone());
        }

        let to_abs = |rel_opt: Option<String>| -> Option<String> {
            rel_opt
                .and_then(|rel| resolve_contained_path(base_dir, &rel))
                .map(|p| p.to_string_lossy().to_string())
        };

        (to_abs(default_rel), to_abs(light_rel), to_abs(dark_rel))
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionInfo {
    pub id: String,
    pub name: String,
    pub version: String,
    pub display_name: String,
    pub description: String,
    pub author: String,
    pub icon_path: Option<String>,
    pub icon_path_light: Option<String>,
    pub icon_path_dark: Option<String>,
    pub homepage: Option<String>,
    pub display_name_i18n: Option<HashMap<String, String>>,
    pub description_i18n: Option<HashMap<String, String>>,
    pub dir_path: String,
    pub enabled: bool,
    pub contributes: ExtensionContributes,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpServerInfo {
    pub name: String,
    pub command: String,
    pub args: Vec<String>,
    pub env: Option<HashMap<String, String>>,
    pub url: Option<String>,
    pub transport: String,
    pub enabled: bool,
    pub extension_id: Option<String>,
    pub extension_name: Option<String>,
    pub is_extension_provided: bool,
    pub source: String,
    pub source_label: String,
    pub source_path: String,
    pub source_paths: Vec<String>,
    pub plugin_name: Option<String>,
}

/// Cartella globale delle estensioni TauCode: ~/.taucode/extensions/
pub fn get_taucode_extensions_dir() -> Result<PathBuf, String> {
    let home = dirs::home_dir().ok_or_else(|| "Impossibile determinare la home directory utente".to_string())?;
    let dir = home.join(".taucode").join("extensions");
    if !dir.exists() {
        std::fs::create_dir_all(&dir).map_err(|e| format!("Errore creazione cartella estensioni {}: {}", dir.display(), e))?;
    }
    Ok(dir)
}

/// Cartella globale delle skill di Antigravity: ~/.gemini/config/skills/
pub fn get_global_antigravity_skills_dir() -> Option<PathBuf> {
    let home = dirs::home_dir()?;
    let dir = home.join(".gemini").join("config").join("skills");
    if !dir.exists() {
        let _ = std::fs::create_dir_all(&dir);
    }
    Some(dir)
}

/// File globale di configurazione MCP di Antigravity: ~/.gemini/config/mcp_config.json
pub fn get_global_antigravity_mcp_config_path() -> Option<PathBuf> {
    let home = dirs::home_dir()?;
    let config_dir = home.join(".gemini").join("config");
    if !config_dir.exists() {
        let _ = std::fs::create_dir_all(&config_dir);
    }
    Some(config_dir.join("mcp_config.json"))
}

/// Legge lo stato di abilitazione delle estensioni (default: tutte abilitate se non disabilitate)
fn load_disabled_extensions() -> Vec<String> {
    if let Ok(dir) = get_taucode_extensions_dir() {
        let state_file = dir.join(EXTENSIONS_STATE_FILENAME);
        if state_file.exists() {
            if let Ok(content) = std::fs::read_to_string(&state_file) {
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(&content) {
                    if let Some(arr) = val.get("disabled").and_then(|v| v.as_array()) {
                        return arr.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect();
                    }
                }
            }
        }
    }
    Vec::new()
}

/// Salva lo stato delle estensioni disabilitate
fn save_disabled_extensions(disabled: &[String]) -> Result<(), String> {
    let dir = get_taucode_extensions_dir()?;
    let state_file = dir.join(EXTENSIONS_STATE_FILENAME);
    let json = serde_json::json!({
        "disabled": disabled
    });
    std::fs::write(&state_file, serde_json::to_string_pretty(&json).unwrap_or_default())
        .map_err(|e| format!("Errore salvataggio {}: {}", state_file.display(), e))?;
    Ok(())
}

/// Copia ricorsiva sicura di una cartella (ignora i symlink per prevenire fuga dalla sandbox)
pub fn copy_dir_all(src: &Path, dst: &Path) -> std::io::Result<()> {
    if !dst.exists() {
        std::fs::create_dir_all(dst)?;
    }
    for entry in std::fs::read_dir(src)? {
        let entry = entry?;
        let ty = entry.file_type()?;
        if ty.is_symlink() {
            continue;
        }
        let dest_path = dst.join(entry.file_name());
        if ty.is_dir() {
            copy_dir_all(&entry.path(), &dest_path)?;
        } else if ty.is_file() {
            std::fs::copy(entry.path(), dest_path)?;
        }
    }
    Ok(())
}

/// Scansiona tutte le estensioni installate in ~/.taucode/extensions/
pub fn scan_installed_extensions() -> Result<Vec<ExtensionInfo>, String> {
    let dir = get_taucode_extensions_dir()?;
    let disabled_ids = load_disabled_extensions();
    let mut extensions = Vec::new();

    let entries = match std::fs::read_dir(&dir) {
        Ok(e) => e,
        Err(err) => return Err(format!("Errore lettura cartella estensioni {}: {}", dir.display(), err)),
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            let manifest_path = path.join(EXTENSION_MANIFEST_FILENAME);
            if manifest_path.exists() {
                if let Ok(raw) = std::fs::read_to_string(&manifest_path) {
                    if let Ok(manifest) = serde_json::from_str::<ExtensionManifest>(&raw) {
                        if validate_safe_id(&manifest.id, "Extension ID").is_err() {
                            continue;
                        }
                        let is_enabled = !disabled_ids.contains(&manifest.id);
                        let (icon_path, icon_path_light, icon_path_dark) = manifest.resolve_icons(&path);

                        extensions.push(ExtensionInfo {
                            id: manifest.id,
                            name: manifest.name,
                            version: manifest.version,
                            display_name: manifest.display_name.unwrap_or_else(|| "".to_string()),
                            description: manifest.description.unwrap_or_default(),
                            author: manifest.author.unwrap_or_default(),
                            icon_path,
                            icon_path_light,
                            icon_path_dark,
                            homepage: manifest.homepage,
                            display_name_i18n: manifest.display_name_i18n,
                            description_i18n: manifest.description_i18n,
                            dir_path: path.to_string_lossy().to_string(),
                            enabled: is_enabled,
                            contributes: manifest.contributes,
                        });
                    }
                }
            }
        }
    }

    // Ordina per display_name / name
    extensions.sort_by(|a, b| {
        let name_a = if !a.display_name.is_empty() { &a.display_name } else { &a.name };
        let name_b = if !b.display_name.is_empty() { &b.display_name } else { &b.name };
        name_a.to_lowercase().cmp(&name_b.to_lowercase())
    });

    Ok(extensions)
}

/// Sincronizza le skill e i server MCP delle estensioni attive con Antigravity senza emettere eventi
pub fn sync_extensions_ai_assets_silent() -> Result<(), String> {
    let extensions = scan_installed_extensions()?;
    let active_extensions: Vec<&ExtensionInfo> = extensions.iter().filter(|e| e.enabled).collect();

    // 1. Sincronizzazione Skills in ~/.gemini/config/skills/ e ~/.gemini/antigravity/builtin/skills/
    if let Some(global_skills_dir) = get_global_antigravity_skills_dir() {
        let active_ext_ids: Vec<&str> = active_extensions.iter().map(|e| e.id.as_str()).collect();
        let builtin_skills_dir = dirs::home_dir().map(|h| h.join(".gemini").join("antigravity").join("builtin").join("skills"));
        let all_target_dirs: Vec<PathBuf> = vec![Some(global_skills_dir), builtin_skills_dir].into_iter().flatten().collect();

        for skills_dir in all_target_dirs {
            // Pulisci skill orfane (estensioni disinstallate o disabilitate)
            if let Ok(entries) = std::fs::read_dir(&skills_dir) {
                for entry in entries.flatten() {
                    let p = entry.path();
                    if p.is_dir() {
                        let tag_file = p.join(".taucode_extension");
                        if tag_file.exists() {
                            let should_remove = match std::fs::read_to_string(&tag_file) {
                                Ok(c) => match serde_json::from_str::<serde_json::Value>(&c) {
                                    Ok(v) => v.get("extension_id")
                                        .and_then(|x| x.as_str())
                                        .map(|id| !active_ext_ids.contains(&id))
                                        .unwrap_or(true),
                                    Err(_) => true,
                                },
                                Err(_) => true,
                            };
                            if should_remove {
                                let _ = std::fs::remove_dir_all(&p);
                            }
                        }
                    }
                }
            }

            // Copia e aggiorna le skill per le estensioni abilitate
            for ext in &active_extensions {
                let ext_dir = PathBuf::from(&ext.dir_path);
                for skill_contrib in &ext.contributes.skills {
                    if validate_safe_id(&skill_contrib.name, "Skill name").is_err() {
                        continue;
                    }
                    let Some(source) = resolve_contained_path(&ext_dir, &skill_contrib.path) else {
                        continue;
                    };
                    let target = skills_dir.join(&skill_contrib.name);
                    if source.exists() && source.is_dir() {
                        let _ = copy_dir_all(&source, &target);
                        // Salva metadati dell'estensione sorgente nella skill
                        let tag_content = serde_json::json!({
                            "extension_id": ext.id,
                            "extension_name": if !ext.display_name.is_empty() { &ext.display_name } else { &ext.name },
                            "version": ext.version
                        });
                        let _ = std::fs::write(target.join(".taucode_extension"), tag_content.to_string());
                    }
                }
            }
        }
    }

    // 2. Sincronizzazione MCP Servers in ~/.gemini/config/mcp_config.json
    if let Some(mcp_config_path) = get_global_antigravity_mcp_config_path() {
        let mut root_val: serde_json::Value = if mcp_config_path.exists() {
            std::fs::read_to_string(&mcp_config_path)
                .ok()
                .and_then(|raw| serde_json::from_str(&raw).ok())
                .unwrap_or_else(|| serde_json::json!({ "mcpServers": {} }))
        } else {
            serde_json::json!({ "mcpServers": {} })
        };

        if !root_val.is_object() {
            root_val = serde_json::json!({ "mcpServers": {} });
        }

        let mcp_map = root_val
            .as_object_mut()
            .and_then(|obj| obj.entry("mcpServers").or_insert_with(|| serde_json::json!({})).as_object_mut());

        if let Some(servers) = mcp_map {
            // Rimuovi server MCP appartenenti a estensioni ora disabilitate o disinstallate
            let active_ext_ids: Vec<&str> = active_extensions.iter().map(|e| e.id.as_str()).collect();
            servers.retain(|_k, v| {
                if let Some(ext_id) = v.get("_taucode_extension_id").and_then(|x| x.as_str()) {
                    active_ext_ids.contains(&ext_id)
                } else {
                    true // Mantieni server MCP configurati manualmente dall'utente
                }
            });

            // Aggiungi o aggiorna i server MCP delle estensioni abilitate
            for ext in &active_extensions {
                let ext_dir_str = &ext.dir_path;
                let ext_name = if !ext.display_name.is_empty() { &ext.display_name } else { &ext.name };

                for (server_name, mcp_def) in &ext.contributes.mcp_servers {
                    let cmd = mcp_def.command.replace("${extensionPath}", ext_dir_str);
                    let args: Vec<String> = mcp_def.args.iter()
                        .map(|a| a.replace("${extensionPath}", ext_dir_str))
                        .collect();

                    let mut env_map = serde_json::Map::new();
                    if let Some(envs) = &mcp_def.env {
                        for (k, v) in envs {
                            env_map.insert(k.clone(), serde_json::Value::String(v.replace("${extensionPath}", ext_dir_str)));
                        }
                    }

                    let mut s_val = serde_json::json!({
                        "command": cmd,
                        "args": args,
                        "_taucode_extension_id": ext.id,
                        "_taucode_extension_name": ext_name,
                    });

                    if !env_map.is_empty() {
                        s_val["env"] = serde_json::Value::Object(env_map);
                    }
                    if let Some(url) = &mcp_def.url {
                        s_val["url"] = serde_json::Value::String(url.clone());
                    }

                    // Preserva l'eventuale stato "disabled" impostato dall'utente
                    if let Some(existing_disabled) = servers
                        .get(server_name)
                        .and_then(|v| v.get("disabled"))
                        .and_then(|v| v.as_bool())
                    {
                        if existing_disabled {
                            s_val["disabled"] = serde_json::json!(true);
                        }
                    }

                    servers.insert(server_name.clone(), s_val);
                }
            }
        }

        let _ = std::fs::write(&mcp_config_path, serde_json::to_string_pretty(&root_val).unwrap_or_default());
    }

    Ok(())
}

/// Sincronizza le skill e i server MCP delle estensioni attive ed emette l'evento reattivo terax:extensions-updated
pub fn sync_extensions_ai_assets(app: &AppHandle) -> Result<(), String> {
    sync_extensions_ai_assets_silent()?;
    let _ = app.emit("terax:extensions-updated", ());
    Ok(())
}

/// Trova la cartella radice dell'estensione all'interno di una cartella estratta
fn locate_extension_root(dir: &Path) -> Option<PathBuf> {
    let direct_manifest = dir.join(EXTENSION_MANIFEST_FILENAME);
    if direct_manifest.exists() {
        return Some(dir.to_path_buf());
    }
    // Cerca nelle sottodirectory immediate (es. repository ZIP con cartella master)
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() && p.join(EXTENSION_MANIFEST_FILENAME).exists() {
                return Some(p);
            }
        }
    }
    None
}

// ---------------------------------------------------------------------------
// TAURI COMMANDS
// ---------------------------------------------------------------------------

async fn run_blocking<F, T>(f: F) -> Result<T, String>
where
    F: FnOnce() -> Result<T, String> + Send + 'static,
    T: Send + 'static,
{
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| format!("Errore esecuzione task in background: {}", e))?
}

#[tauri::command]
pub async fn list_extensions() -> Result<Vec<ExtensionInfo>, String> {
    run_blocking(|| {
        let _ = sync_extensions_ai_assets_silent();
        scan_installed_extensions()
    })
    .await
}

#[tauri::command]
pub async fn toggle_extension(app: AppHandle, ext_id: String, enabled: bool) -> Result<Vec<ExtensionInfo>, String> {
    run_blocking(move || {
        let mut disabled = load_disabled_extensions();
        if enabled {
            disabled.retain(|id| id != &ext_id);
        } else if !disabled.contains(&ext_id) {
            disabled.push(ext_id);
        }
        save_disabled_extensions(&disabled)?;
        sync_extensions_ai_assets(&app)?;
        scan_installed_extensions()
    })
    .await
}

#[tauri::command]
pub async fn uninstall_extension(app: AppHandle, ext_id: String) -> Result<(), String> {
    run_blocking(move || {
        let dir = get_taucode_extensions_dir()?;
        let mut target_dir = None;

        if let Ok(installed) = scan_installed_extensions() {
            if let Some(found) = installed.iter().find(|e| e.id == ext_id) {
                target_dir = Some(PathBuf::from(&found.dir_path));
            }
        }

        if target_dir.is_none() && validate_safe_id(&ext_id, "Extension ID").is_ok() {
            let fallback = dir.join(&ext_id);
            if fallback.exists() && fallback.parent() == Some(dir.as_path()) {
                target_dir = Some(fallback);
            }
        }

        if let Some(ext_dir) = target_dir {
            if ext_dir.exists() && ext_dir.parent() == Some(dir.as_path()) {
                std::fs::remove_dir_all(&ext_dir).map_err(|e| format!("Errore eliminazione cartella estensione: {}", e))?;
            }
        }

        // Pulisci id dallo stato dei disabilitati
        let mut disabled = load_disabled_extensions();
        disabled.retain(|id| id != &ext_id);
        let _ = save_disabled_extensions(&disabled);

        // Risincronizza asset IA
        sync_extensions_ai_assets(&app)?;
        Ok(())
    })
    .await
}

fn install_extension_from_dir(app: &AppHandle, ext_root: &Path) -> Result<ExtensionInfo, String> {
    let manifest_raw = std::fs::read_to_string(ext_root.join(EXTENSION_MANIFEST_FILENAME))
        .map_err(|e| format!("Impossibile leggere manifest: {}", e))?;
    let manifest: ExtensionManifest = serde_json::from_str(&manifest_raw)
        .map_err(|e| format!("Errore parsing '{}': {}", EXTENSION_MANIFEST_FILENAME, e))?;

    validate_safe_id(&manifest.id, "Extension ID")?;

    let base_dir = get_taucode_extensions_dir()?;
    let dest_dir = base_dir.join(&manifest.id);
    if dest_dir.parent() != Some(base_dir.as_path()) {
        return Err("Percorso di destinazione estensione non valido.".to_string());
    }
    if dest_dir.exists() {
        let _ = std::fs::remove_dir_all(&dest_dir);
    }

    copy_dir_all(ext_root, &dest_dir)
        .map_err(|e| format!("Errore copia estensione nella cartella globale: {}", e))?;

    // Assicura che la nuova estensione sia abilitata
    let mut disabled = load_disabled_extensions();
    disabled.retain(|id| id != &manifest.id);
    let _ = save_disabled_extensions(&disabled);

    // Sincronizza subito Skill e MCP
    sync_extensions_ai_assets(app)?;

    let (icon_path, icon_path_light, icon_path_dark) = manifest.resolve_icons(&dest_dir);

    Ok(ExtensionInfo {
        id: manifest.id,
        name: manifest.name,
        version: manifest.version,
        display_name: manifest.display_name.unwrap_or_default(),
        description: manifest.description.unwrap_or_default(),
        author: manifest.author.unwrap_or_default(),
        icon_path,
        icon_path_light,
        icon_path_dark,
        homepage: manifest.homepage,
        display_name_i18n: manifest.display_name_i18n,
        description_i18n: manifest.description_i18n,
        dir_path: dest_dir.to_string_lossy().to_string(),
        enabled: true,
        contributes: manifest.contributes,
    })
}

fn install_extension_from_zip_file(app: &AppHandle, path: &Path) -> Result<ExtensionInfo, String> {
    if !path.exists() {
        return Err(format!("File archivio non trovato: {}", path.display()));
    }

    let temp_dir = tempfile::tempdir().map_err(|e| format!("Errore creazione cartella temporanea: {}", e))?;
    let file = std::fs::File::open(path).map_err(|e| format!("Errore apertura file {}: {}", path.display(), e))?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| format!("Errore lettura archivio (.tauext / .zip): {}", e))?;

    if archive.len() > MAX_EXTENSION_ARCHIVE_FILES {
        return Err(format!(
            "Archivio non valido: contiene troppi file ({} > max {}).",
            archive.len(),
            MAX_EXTENSION_ARCHIVE_FILES
        ));
    }

    let mut total_extracted: u64 = 0;

    for i in 0..archive.len() {
        let f = archive.by_index(i).map_err(|e| e.to_string())?;
        // Salta eventuali symlink nell'archivio ZIP
        if f.unix_mode().map(|m| (m & 0o170000) == 0o120000).unwrap_or(false) {
            continue;
        }
        let outpath = match f.enclosed_name() {
            Some(p) => temp_dir.path().join(p),
            None => continue,
        };

        if f.is_dir() {
            std::fs::create_dir_all(&outpath).map_err(|e| e.to_string())?;
        } else {
            if let Some(p) = outpath.parent() {
                if !p.exists() {
                    std::fs::create_dir_all(p).map_err(|e| e.to_string())?;
                }
            }
            let remaining = MAX_EXTENSION_EXTRACTED_BYTES.saturating_sub(total_extracted);
            let mut limited = f.take(remaining.saturating_add(1));
            let mut outfile = std::fs::File::create(&outpath).map_err(|e| e.to_string())?;
            let written = std::io::copy(&mut limited, &mut outfile).map_err(|e| e.to_string())?;
            total_extracted = total_extracted.saturating_add(written);
            if total_extracted > MAX_EXTENSION_EXTRACTED_BYTES {
                return Err(format!(
                    "Archivio rifiutato: supera la dimensione massima estraibile di {} MB.",
                    MAX_EXTENSION_EXTRACTED_BYTES / (1024 * 1024)
                ));
            }
        }
    }

    let ext_root = locate_extension_root(temp_dir.path())
        .ok_or_else(|| format!("Manifest '{}' mancante nell'archivio ZIP.", EXTENSION_MANIFEST_FILENAME))?;

    install_extension_from_dir(app, &ext_root)
}

fn is_direct_archive_url(url: &str) -> bool {
    let without_query = url.split(&['?', '#'][..]).next().unwrap_or(url).to_lowercase();
    without_query.ends_with(".tauext") || without_query.ends_with(".zip")
}

async fn download_bytes_to_temp(client: &reqwest::Client, url: &str) -> Result<tempfile::NamedTempFile, String> {
    if !url.starts_with("https://") {
        return Err("Per motivi di sicurezza i pacchetti estensione possono essere scaricati solo via HTTPS.".to_string());
    }

    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Errore download {}: {}", url, e))?;

    if resp.url().scheme() != "https" {
        return Err("Redirect verso protocollo non sicuro (non HTTPS) bloccato.".to_string());
    }

    if !resp.status().is_success() {
        return Err(format!("Download fallito ({}) con stato HTTP {}", url, resp.status()));
    }

    if let Some(len) = resp.content_length() {
        if len > MAX_EXTENSION_DOWNLOAD_BYTES {
            return Err(format!(
                "Il pacchetto supera la dimensione massima consentita ({} MB).",
                MAX_EXTENSION_DOWNLOAD_BYTES / (1024 * 1024)
            ));
        }
    }

    let mut tmp = tempfile::NamedTempFile::new()
        .map_err(|e| format!("Errore creazione file temporaneo: {}", e))?;

    let mut total: u64 = 0;
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| format!("Errore lettura pacchetto scaricato: {}", e))?;
        total = total.saturating_add(chunk.len() as u64);
        if total > MAX_EXTENSION_DOWNLOAD_BYTES {
            return Err(format!(
                "Il pacchetto supera la dimensione massima consentita ({} MB).",
                MAX_EXTENSION_DOWNLOAD_BYTES / (1024 * 1024)
            ));
        }
        std::io::Write::write_all(&mut tmp, &chunk)
            .map_err(|e| format!("Errore scrittura file temporaneo: {}", e))?;
    }

    if total == 0 {
        return Err("Il pacchetto scaricato è vuoto.".to_string());
    }

    Ok(tmp)
}

async fn download_github_extension_package(owner: &str, repo: &str) -> Result<tempfile::NamedTempFile, String> {
    let api_client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .user_agent("TauCode-IDE")
        .build()
        .map_err(|e| format!("Errore client HTTP: {}", e))?;

    let dl_client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .user_agent("TauCode-IDE")
        .build()
        .map_err(|e| format!("Errore client HTTP: {}", e))?;

    let mut fallback_urls: Vec<String> = Vec::new();

    // 1. Cerca pacchetto .tauext (o .zip) nell'ultima GitHub Release
    let rel_api = format!("https://api.github.com/repos/{}/{}/releases/latest", owner, repo);
    if let Ok(resp) = api_client.get(&rel_api).send().await {
        if resp.status().is_success() {
            if let Ok(val) = resp.json::<serde_json::Value>().await {
                if let Some(assets) = val.get("assets").and_then(|v| v.as_array()) {
                    let mut tauext_url: Option<String> = None;
                    let mut zip_url: Option<String> = None;
                    for asset in assets {
                        let name = asset.get("name").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
                        let dl = asset.get("browser_download_url").and_then(|v| v.as_str());
                        if let Some(u) = dl {
                            if name.ends_with(".tauext") && tauext_url.is_none() {
                                tauext_url = Some(u.to_string());
                            } else if name.ends_with(".zip") && zip_url.is_none() {
                                zip_url = Some(u.to_string());
                            }
                        }
                    }
                    if let Some(u) = tauext_url {
                        if let Ok(tmp) = download_bytes_to_temp(&dl_client, &u).await {
                            return Ok(tmp);
                        }
                    }
                    if let Some(u) = zip_url {
                        if let Ok(tmp) = download_bytes_to_temp(&dl_client, &u).await {
                            return Ok(tmp);
                        }
                    }
                }
                if let Some(zipball) = val.get("zipball_url").and_then(|v| v.as_str()) {
                    fallback_urls.push(zipball.to_string());
                }
            }
        }
    }

    // 2. Fallback: scarica l'archivio ZIP del repository GitHub (senza usare git)
    fallback_urls.push(format!("https://github.com/{}/{}/archive/refs/heads/main.zip", owner, repo));
    fallback_urls.push(format!("https://github.com/{}/{}/archive/refs/heads/master.zip", owner, repo));
    fallback_urls.push(format!("https://api.github.com/repos/{}/{}/zipball", owner, repo));

    let mut last_err = "Nessun pacchetto trovato sul repository GitHub.".to_string();
    for url in fallback_urls {
        match download_bytes_to_temp(&dl_client, &url).await {
            Ok(tmp) => return Ok(tmp),
            Err(e) => last_err = e,
        }
    }

    Err(format!(
        "Impossibile scaricare il pacchetto dell'estensione da GitHub ({}/{}): {}",
        owner, repo, last_err
    ))
}

#[tauri::command]
pub async fn install_extension_zip(app: AppHandle, zip_path: String) -> Result<ExtensionInfo, String> {
    run_blocking(move || {
        let path = PathBuf::from(&zip_path);
        install_extension_from_zip_file(&app, &path)
    })
    .await
}

#[tauri::command]
pub async fn install_extension_git(app: AppHandle, repo_url: String) -> Result<ExtensionInfo, String> {
    let trimmed_url = repo_url.trim().to_string();
    if trimmed_url.starts_with("http://") {
        return Err("Per motivi di sicurezza usa un URL HTTPS (http:// non è consentito).".to_string());
    }
    if !trimmed_url.starts_with("https://") && !trimmed_url.starts_with("git@") {
        return Err("URL del repository o pacchetto non valido.".to_string());
    }

    // 1. Download diretto se l'URL punta già a un pacchetto .tauext / .zip
    if trimmed_url.starts_with("https://") && is_direct_archive_url(&trimmed_url) {
        let dl_client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(60))
            .user_agent("TauCode-IDE")
            .build()
            .map_err(|e| format!("Errore client HTTP: {}", e))?;
        let tmp = download_bytes_to_temp(&dl_client, &trimmed_url).await?;
        return run_blocking(move || install_extension_from_zip_file(&app, tmp.path())).await;
    }

    // 2. Repository GitHub: scarica direttamente il pacchetto .tauext della release o l'archivio ZIP (senza git)
    if let Some((owner, repo)) = extract_github_owner_repo(&trimmed_url) {
        let tmp = download_github_extension_package(&owner, &repo).await?;
        return run_blocking(move || install_extension_from_zip_file(&app, tmp.path())).await;
    }

    // 3. Fallback per repository Git non-GitHub (es. GitLab / SSH)
    run_blocking(move || {
        let temp_dir = tempfile::tempdir().map_err(|e| format!("Errore creazione cartella temporanea: {}", e))?;

        let mut cmd = std::process::Command::new("git");
        crate::modules::proc::hide_console(&mut cmd);
        cmd.env("GIT_TERMINAL_PROMPT", "0")
            .args(["clone", "--depth", "1", &trimmed_url])
            .arg(temp_dir.path());

        let output = cmd
            .output()
            .map_err(|e| format!("Impossibile avviare 'git clone' (verifica che Git sia installato o usa un URL GitHub / .tauext): {}", e))?;

        if !output.status.success() {
            let err = String::from_utf8_lossy(&output.stderr);
            return Err(format!("Errore durante 'git clone': {}", err.trim()));
        }

        let ext_root = locate_extension_root(temp_dir.path())
            .ok_or_else(|| format!("Il repository clonato non contiene '{}'.", EXTENSION_MANIFEST_FILENAME))?;

        install_extension_from_dir(&app, &ext_root)
    })
    .await
}

#[tauri::command]
pub async fn fetch_awesome_extensions(url: String) -> Result<serde_json::Value, String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") && !trimmed.starts_with("http://") {
        let local_path = PathBuf::from(trimmed);
        if local_path.exists() && local_path.is_file() {
            let raw = std::fs::read_to_string(&local_path)
                .map_err(|e| format!("Impossibile leggere il file locale {}: {}", trimmed, e))?;
            return serde_json::from_str::<serde_json::Value>(&raw)
                .map_err(|e| format!("JSON awesome locale non valido: {}", e));
        }
        return Err("URL o percorso file locale non valido.".to_string());
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .user_agent("TauCode-IDE")
        .build()
        .map_err(|e| format!("Errore client HTTP: {}", e))?;

    let resp = client
        .get(trimmed)
        .send()
        .await
        .map_err(|e| format!("Impossibile scaricare la lista awesome da GitHub: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("GitHub ha risposto con stato HTTP {}", resp.status()));
    }

    resp.json::<serde_json::Value>()
        .await
        .map_err(|e| format!("JSON awesome non valido: {}", e))
}

fn extract_github_owner_repo(url: &str) -> Option<(String, String)> {
    let trimmed = url.trim().trim_end_matches('/').trim_end_matches(".git");
    let lower = trimmed.to_lowercase();
    let idx = lower.find("github.com/")?;
    let rest = &trimmed[idx + "github.com/".len()..];
    let mut parts = rest.split('/');
    let owner = parts.next()?.trim();
    let repo = parts.next()?.trim();
    if owner.is_empty() || repo.is_empty() {
        return None;
    }
    Some((owner.to_string(), repo.to_string()))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GithubRepoMeta {
    pub stars: Option<u64>,
    #[serde(rename = "latestVersion")]
    pub latest_version: Option<String>,
}

#[tauri::command]
pub async fn fetch_github_repo_meta(repo_urls: Vec<String>) -> Result<HashMap<String, GithubRepoMeta>, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .user_agent("TauCode-IDE")
        .build()
        .map_err(|e| format!("Errore client HTTP: {}", e))?;

    let mut result = HashMap::new();
    let mut seen: HashMap<String, GithubRepoMeta> = HashMap::new();

    for url in repo_urls {
        let Some((owner, repo)) = extract_github_owner_repo(&url) else {
            continue;
        };
        let key = format!("{}/{}", owner.to_lowercase(), repo.to_lowercase());
        if let Some(cached) = seen.get(&key) {
            result.insert(url, cached.clone());
            continue;
        }

        let mut stars: Option<u64> = None;
        let mut default_branch = "main".to_string();
        let mut latest_version: Option<String> = None;

        // 1. Repo info (stars + default_branch)
        let repo_api = format!("https://api.github.com/repos/{}/{}", owner, repo);
        if let Ok(resp) = client.get(&repo_api).send().await {
            if resp.status().is_success() {
                if let Ok(val) = resp.json::<serde_json::Value>().await {
                    stars = val.get("stargazers_count").and_then(|v| v.as_u64());
                    if let Some(br) = val.get("default_branch").and_then(|v| v.as_str()) {
                        default_branch = br.to_string();
                    }
                }
            }
        }

        // 2. Latest GitHub Release tag_name
        let rel_api = format!("https://api.github.com/repos/{}/{}/releases/latest", owner, repo);
        if let Ok(resp) = client.get(&rel_api).send().await {
            if resp.status().is_success() {
                if let Ok(val) = resp.json::<serde_json::Value>().await {
                    if let Some(tag) = val.get("tag_name").and_then(|v| v.as_str()) {
                        let clean = tag.trim().trim_start_matches('v').trim_start_matches('V').to_string();
                        if !clean.is_empty() {
                            latest_version = Some(clean);
                        }
                    }
                }
            }
        }

        // 3. Fallback: read version from raw taucode-extension.json on default branch
        if latest_version.is_none() {
            let manifest_url = format!(
                "https://raw.githubusercontent.com/{}/{}/{}/{}",
                owner, repo, default_branch, EXTENSION_MANIFEST_FILENAME
            );
            if let Ok(resp) = client.get(&manifest_url).send().await {
                if resp.status().is_success() {
                    if let Ok(val) = resp.json::<serde_json::Value>().await {
                        if let Some(ver) = val.get("version").and_then(|v| v.as_str()) {
                            let clean = ver.trim().trim_start_matches('v').trim_start_matches('V').to_string();
                            if !clean.is_empty() {
                                latest_version = Some(clean);
                            }
                        }
                    }
                }
            }
        }

        let meta = GithubRepoMeta { stars, latest_version };
        seen.insert(key, meta.clone());
        result.insert(url, meta);
    }

    Ok(result)
}

#[derive(Debug, Clone)]
struct McpConfigSource {
    path: PathBuf,
    source: String,
    source_label: String,
    plugin_name: Option<String>,
}

fn discover_mcp_config_sources(home: Option<&Path>, workspace_root: Option<&Path>) -> Vec<McpConfigSource> {
    let mut sources = Vec::new();
    let mut seen_paths = std::collections::HashSet::new();

    let mut push_unique = |path: PathBuf, source: &str, source_label: String, plugin_name: Option<String>| {
        let key = path.to_string_lossy().to_lowercase();
        if seen_paths.insert(key) {
            sources.push(McpConfigSource {
                path,
                source: source.to_string(),
                source_label,
                plugin_name,
            });
        }
    };

    if let Some(home_dir) = home {
        let gemini = home_dir.join(".gemini");
        // 1. Global Antigravity configs (modern + legacy/app paths)
        for rel in [
            ["config", "mcp_config.json"],
            ["antigravity", "mcp_config.json"],
            ["antigravity-ide", "mcp_config.json"],
        ] {
            let p = gemini.join(rel[0]).join(rel[1]);
            push_unique(p, "antigravity-global", "Antigravity (Globali)".to_string(), None);
        }

        // 2. Antigravity plugins
        for plugin_root in [
            gemini.join("config").join("plugins"),
            gemini.join("antigravity").join("plugins"),
        ] {
            if plugin_root.exists() && plugin_root.is_dir() {
                if let Ok(entries) = std::fs::read_dir(&plugin_root) {
                    for entry in entries.flatten() {
                        let dir = entry.path();
                        if dir.is_dir() {
                            let cfg = dir.join("mcp_config.json");
                            if cfg.exists() {
                                let pname = dir
                                    .file_name()
                                    .map(|n| n.to_string_lossy().to_string())
                                    .unwrap_or_else(|| "plugin".to_string());
                                push_unique(
                                    cfg,
                                    "antigravity-plugin",
                                    format!("Plugin: {}", pname),
                                    Some(pname),
                                );
                            }
                        }
                    }
                }
            }
        }
    }

    // 3. Workspace-level MCP configs
    if let Some(ws) = workspace_root {
        for folder in [".agents", ".agent", "_agents", "_agent"] {
            let cfg = ws.join(folder).join("mcp_config.json");
            if cfg.exists() {
                push_unique(cfg, "workspace", "Workspace".to_string(), None);
            }
        }
    }

    sources
}

fn collect_mcp_servers_from_sources(sources: &[McpConfigSource]) -> Vec<McpServerInfo> {
    let mut result: Vec<McpServerInfo> = Vec::new();
    let mut index_by_key: HashMap<String, usize> = HashMap::new();

    for src in sources {
        if !src.path.exists() {
            continue;
        }
        let Ok(raw) = std::fs::read_to_string(&src.path) else {
            continue;
        };
        let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) else {
            continue;
        };
        let Some(servers) = val.get("mcpServers").and_then(|v| v.as_object()) else {
            continue;
        };

        let path_str = src.path.to_string_lossy().to_string();

        for (name, s) in servers {
            let command = s.get("command").and_then(|v| v.as_str()).unwrap_or_default().to_string();
            let args: Vec<String> = s
                .get("args")
                .and_then(|v| v.as_array())
                .map(|arr| arr.iter().filter_map(|x| x.as_str().map(|st| st.to_string())).collect())
                .unwrap_or_default();

            let env = s.get("env").and_then(|v| v.as_object()).map(|obj| {
                obj.iter()
                    .filter_map(|(k, v)| v.as_str().map(|st| (k.clone(), st.to_string())))
                    .collect()
            });

            let url = s
                .get("url")
                .or_else(|| s.get("serverUrl"))
                .or_else(|| s.get("httpUrl"))
                .and_then(|v| v.as_str())
                .map(|st| st.to_string());

            let transport = if let Some(ref u) = url {
                if u.to_lowercase().contains("/sse") {
                    "sse".to_string()
                } else {
                    "http".to_string()
                }
            } else {
                "stdio".to_string()
            };

            let is_disabled = s.get("disabled").and_then(|v| v.as_bool()).unwrap_or(false);
            let ext_id = s.get("_taucode_extension_id").and_then(|v| v.as_str()).map(|st| st.to_string());
            let ext_name = s.get("_taucode_extension_name").and_then(|v| v.as_str()).map(|st| st.to_string());
            let is_ext = ext_id.is_some();

            let eff_source = if is_ext {
                "extension".to_string()
            } else {
                src.source.clone()
            };
            let eff_label = if is_ext {
                ext_name
                    .clone()
                    .or_else(|| ext_id.clone())
                    .unwrap_or_else(|| "Estensione TauCode".to_string())
            } else {
                src.source_label.clone()
            };

            // Deduplica i server globali/estensione con lo stesso nome presenti in più mcp_config.json globali
            let scope_key = if eff_source == "antigravity-global" || eff_source == "extension" {
                format!("global::{}", name.to_lowercase())
            } else {
                format!("{}::{}::{}", eff_source, src.source_label.to_lowercase(), name.to_lowercase())
            };

            if let Some(&idx) = index_by_key.get(&scope_key) {
                let existing = &mut result[idx];
                if !existing.source_paths.iter().any(|p| p.eq_ignore_ascii_case(&path_str)) {
                    existing.source_paths.push(path_str.clone());
                }
                // Se una delle copie globali è attiva, il server è ancora attivo in Antigravity
                if !is_disabled {
                    existing.enabled = true;
                }
                if !existing.is_extension_provided && is_ext {
                    existing.is_extension_provided = true;
                    existing.extension_id = ext_id;
                    existing.extension_name = ext_name;
                    existing.source = "extension".to_string();
                    existing.source_label = eff_label;
                }
                continue;
            }

            let idx = result.len();
            index_by_key.insert(scope_key, idx);
            result.push(McpServerInfo {
                name: name.clone(),
                command,
                args,
                env,
                url,
                transport,
                enabled: !is_disabled,
                extension_id: ext_id,
                extension_name: ext_name,
                is_extension_provided: is_ext,
                source: eff_source,
                source_label: eff_label,
                source_path: path_str.clone(),
                source_paths: vec![path_str.clone()],
                plugin_name: src.plugin_name.clone(),
            });
        }
    }

    result.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    result
}

fn resolve_target_mcp_paths(source_path: Option<String>, source_paths: Option<Vec<String>>) -> Vec<PathBuf> {
    let mut paths: Vec<PathBuf> = Vec::new();
    let mut seen = std::collections::HashSet::new();

    if let Some(list) = source_paths {
        for p in list {
            let trimmed = p.trim();
            if !trimmed.is_empty() && seen.insert(trimmed.to_lowercase()) {
                paths.push(PathBuf::from(trimmed));
            }
        }
    }
    if let Some(p) = source_path {
        let trimmed = p.trim();
        if !trimmed.is_empty() && seen.insert(trimmed.to_lowercase()) {
            paths.push(PathBuf::from(trimmed));
        }
    }
    if paths.is_empty() {
        if let Some(default_path) = get_global_antigravity_mcp_config_path() {
            paths.push(default_path);
        }
    }
    paths
}

fn toggle_mcp_server_in_paths(name: &str, enabled: bool, paths: &[PathBuf]) -> Result<(), String> {
    let mut updated_any = false;
    for config_path in paths {
        if !config_path.exists() {
            continue;
        }
        let raw = std::fs::read_to_string(config_path)
            .map_err(|e| format!("Errore lettura {}: {}", config_path.display(), e))?;
        let mut val: serde_json::Value = serde_json::from_str(&raw)
            .map_err(|e| format!("JSON non valido in {}: {}", config_path.display(), e))?;

        if let Some(servers) = val.get_mut("mcpServers").and_then(|v| v.as_object_mut()) {
            if let Some(s) = servers.get_mut(name) {
                s["disabled"] = serde_json::json!(!enabled);
                let out = serde_json::to_string_pretty(&val)
                    .map_err(|e| format!("Errore serializzazione JSON: {}", e))?;
                std::fs::write(config_path, out)
                    .map_err(|e| format!("Errore scrittura {}: {}", config_path.display(), e))?;
                updated_any = true;
            }
        }
    }
    if !updated_any && !paths.is_empty() {
        return Err(format!("Server MCP '{}' non trovato nei file di configurazione", name));
    }
    Ok(())
}

fn delete_mcp_server_in_paths(name: &str, paths: &[PathBuf]) -> Result<(), String> {
    for config_path in paths {
        if !config_path.exists() {
            continue;
        }
        let raw = std::fs::read_to_string(config_path)
            .map_err(|e| format!("Errore lettura {}: {}", config_path.display(), e))?;
        let mut val: serde_json::Value = serde_json::from_str(&raw)
            .map_err(|e| format!("JSON non valido in {}: {}", config_path.display(), e))?;

        if let Some(servers) = val.get_mut("mcpServers").and_then(|v| v.as_object_mut()) {
            if servers.remove(name).is_some() {
                let out = serde_json::to_string_pretty(&val)
                    .map_err(|e| format!("Errore serializzazione JSON: {}", e))?;
                std::fs::write(config_path, out)
                    .map_err(|e| format!("Errore scrittura {}: {}", config_path.display(), e))?;
            }
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn list_mcp_servers(workspace_root: Option<String>) -> Result<Vec<McpServerInfo>, String> {
    run_blocking(move || {
        let home = dirs::home_dir();
        let ws = workspace_root
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(PathBuf::from);
        let sources = discover_mcp_config_sources(home.as_deref(), ws.as_deref());
        Ok(collect_mcp_servers_from_sources(&sources))
    })
    .await
}

#[tauri::command]
pub async fn toggle_mcp_server(
    name: String,
    enabled: bool,
    source_path: Option<String>,
    source_paths: Option<Vec<String>>,
) -> Result<(), String> {
    run_blocking(move || {
        let paths = resolve_target_mcp_paths(source_path, source_paths);
        toggle_mcp_server_in_paths(&name, enabled, &paths)
    })
    .await
}

#[tauri::command]
pub async fn delete_mcp_server(
    name: String,
    source_path: Option<String>,
    source_paths: Option<Vec<String>>,
) -> Result<(), String> {
    run_blocking(move || {
        let paths = resolve_target_mcp_paths(source_path, source_paths);
        delete_mcp_server_in_paths(&name, &paths)
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_scan_and_sync() {
        let manifest_json = r#"{
            "id": "taucode.test-extension",
            "name": "test-extension",
            "displayName": "Test Extension",
            "version": "1.0.0",
            "description": "Test extension description",
            "contributes": {
                "skills": [
                    { "name": "test-skill", "path": "skills/test-skill" }
                ],
                "mcpServers": {
                    "test-server": {
                        "command": "node",
                        "args": ["test.js"]
                    }
                }
            }
        }"#;

        let manifest: Result<ExtensionManifest, _> = serde_json::from_str(manifest_json);
        assert!(manifest.is_ok(), "Manifest should parse correctly");
        let manifest = manifest.unwrap();
        assert_eq!(manifest.id, "taucode.test-extension");
        assert_eq!(manifest.contributes.skills.len(), 1);
        assert_eq!(manifest.contributes.mcp_servers.len(), 1);

        let temp_dir = tempfile::tempdir().expect("Failed to create tempdir");
        let manifest_path = temp_dir.path().join(EXTENSION_MANIFEST_FILENAME);
        std::fs::write(&manifest_path, manifest_json).expect("Failed to write manifest");
        assert!(locate_extension_root(temp_dir.path()).is_some());

        // Verifiche sui path di default
        assert!(get_taucode_extensions_dir().is_ok());
    }

    #[test]
    fn test_themed_icons_resolution() {
        let base = Path::new("/extensions/my-ext");

        // 1. Single string icon
        let json_single = r#"{
            "id": "ext.single",
            "name": "single",
            "version": "1.0.0",
            "icon": "icon.png"
        }"#;
        let manifest_single: ExtensionManifest = serde_json::from_str(json_single).unwrap();
        let (icon, light, dark) = manifest_single.resolve_icons(base);
        assert_eq!(icon, Some(base.join("icon.png").to_string_lossy().to_string()));
        assert_eq!(light, Some(base.join("icon.png").to_string_lossy().to_string()));
        assert_eq!(dark, Some(base.join("icon.png").to_string_lossy().to_string()));

        // 2. Themed icon object with light & dark
        let json_themed = r#"{
            "id": "ext.themed",
            "name": "themed",
            "version": "1.0.0",
            "icon": {
                "light": "icons/light.svg",
                "dark": "icons/dark.svg"
            }
        }"#;
        let manifest_themed: ExtensionManifest = serde_json::from_str(json_themed).unwrap();
        let (icon, light, dark) = manifest_themed.resolve_icons(base);
        assert_eq!(light, Some(base.join("icons/light.svg").to_string_lossy().to_string()));
        assert_eq!(dark, Some(base.join("icons/dark.svg").to_string_lossy().to_string()));
        assert_eq!(icon, Some(base.join("icons/dark.svg").to_string_lossy().to_string()));

        // 3. Separate iconLight and iconDark properties
        let json_separate = r#"{
            "id": "ext.separate",
            "name": "separate",
            "version": "1.0.0",
            "icon": "icons/default.png",
            "iconLight": "icons/light.png",
            "iconDark": "icons/dark.png"
        }"#;
        let manifest_separate: ExtensionManifest = serde_json::from_str(json_separate).unwrap();
        let (icon, light, dark) = manifest_separate.resolve_icons(base);
        assert_eq!(icon, Some(base.join("icons/default.png").to_string_lossy().to_string()));
        assert_eq!(light, Some(base.join("icons/light.png").to_string_lossy().to_string()));
        assert_eq!(dark, Some(base.join("icons/dark.png").to_string_lossy().to_string()));
    }

    #[test]
    fn test_context_menus_manifest_parsing() {
        let json = r#"{
            "id": "ext.sample",
            "name": "sample",
            "version": "1.0.0",
            "contributes": {
                "contextMenus": [
                    {
                        "id": "convert-model",
                        "title": "Convert...",
                        "titleI18n": { "it": "Converti..." },
                        "target": "file",
                        "fileExtensions": [".foo", ".bar"],
                        "action": "overlay:converter",
                        "submenu": "Export",
                        "submenuI18n": { "it": "Esporta" },
                        "params": { "preset": "default" }
                    }
                ]
            }
        }"#;
        let manifest: ExtensionManifest = serde_json::from_str(json).unwrap();
        assert_eq!(manifest.contributes.context_menus.len(), 1);
        let item = &manifest.contributes.context_menus[0];
        assert_eq!(item.id, "convert-model");
        assert_eq!(item.target.as_deref(), Some("file"));
        assert_eq!(item.file_extensions, vec![".foo", ".bar"]);
        assert_eq!(item.action, "overlay:converter");
        assert_eq!(item.submenu.as_deref(), Some("Export"));
        assert_eq!(
            item.title_i18n.as_ref().and_then(|m| m.get("it")).map(String::as_str),
            Some("Converti...")
        );
    }

    #[test]
    fn test_multisource_mcp_discovery_and_toggle() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let home = tmp.path().join("home");
        let ws = tmp.path().join("workspace");

        // 1. ~/.gemini/config/mcp_config.json (extension + duplicated global server)
        let cfg_global = home.join(".gemini").join("config").join("mcp_config.json");
        std::fs::create_dir_all(cfg_global.parent().unwrap()).unwrap();
        std::fs::write(
            &cfg_global,
            r#"{
                "mcpServers": {
                    "bbmodel-mcp-server": {
                        "_taucode_extension_id": "taucode.blockbench",
                        "_taucode_extension_name": "Blockbench 3D Studio",
                        "command": "node",
                        "args": ["server.cjs"]
                    },
                    "godot-mcp": {
                        "command": "npx",
                        "args": ["-y", "godot-mcp"],
                        "env": { "GODOT_PATH": "/usr/bin/godot" }
                    }
                }
            }"#,
        )
        .unwrap();

        // 2. ~/.gemini/antigravity/mcp_config.json (duplicate godot-mcp + remote HTTP server)
        let cfg_agy = home.join(".gemini").join("antigravity").join("mcp_config.json");
        std::fs::create_dir_all(cfg_agy.parent().unwrap()).unwrap();
        std::fs::write(
            &cfg_agy,
            r#"{
                "mcpServers": {
                    "godot-mcp": {
                        "command": "npx",
                        "args": ["-y", "godot-mcp"]
                    },
                    "remote-figma": {
                        "serverUrl": "https://mcp.figma.com/mcp"
                    }
                }
            }"#,
        )
        .unwrap();

        // 3. Plugin MCP config
        let cfg_plugin = home
            .join(".gemini")
            .join("config")
            .join("plugins")
            .join("my-plugin")
            .join("mcp_config.json");
        std::fs::create_dir_all(cfg_plugin.parent().unwrap()).unwrap();
        std::fs::write(
            &cfg_plugin,
            r#"{ "mcpServers": { "plugin-tool": { "command": "python", "args": ["tool.py"] } } }"#,
        )
        .unwrap();

        // 4. Workspace MCP config
        let cfg_ws = ws.join(".agents").join("mcp_config.json");
        std::fs::create_dir_all(cfg_ws.parent().unwrap()).unwrap();
        std::fs::write(
            &cfg_ws,
            r#"{ "mcpServers": { "ws-db": { "command": "sqlite-mcp", "args": ["dev.db"] } } }"#,
        )
        .unwrap();

        let sources = discover_mcp_config_sources(Some(&home), Some(&ws));
        let servers = collect_mcp_servers_from_sources(&sources);

        assert_eq!(servers.len(), 5);

        let godot = servers.iter().find(|s| s.name == "godot-mcp").unwrap();
        assert_eq!(godot.source, "antigravity-global");
        assert_eq!(godot.source_paths.len(), 2);
        assert!(godot.enabled);

        let figma = servers.iter().find(|s| s.name == "remote-figma").unwrap();
        assert_eq!(figma.transport, "http");
        assert_eq!(figma.url.as_deref(), Some("https://mcp.figma.com/mcp"));

        let plugin_s = servers.iter().find(|s| s.name == "plugin-tool").unwrap();
        assert_eq!(plugin_s.source, "antigravity-plugin");
        assert_eq!(plugin_s.plugin_name.as_deref(), Some("my-plugin"));

        let ws_s = servers.iter().find(|s| s.name == "ws-db").unwrap();
        assert_eq!(ws_s.source, "workspace");

        // Toggle godot-mcp OFF across both global config files
        let paths: Vec<PathBuf> = godot.source_paths.iter().map(PathBuf::from).collect();
        toggle_mcp_server_in_paths("godot-mcp", false, &paths).unwrap();

        let servers_after = collect_mcp_servers_from_sources(&sources);
        let godot_after = servers_after.iter().find(|s| s.name == "godot-mcp").unwrap();
        assert!(!godot_after.enabled);
        assert_eq!(
            godot_after.env.as_ref().and_then(|e| e.get("GODOT_PATH")).map(String::as_str),
            Some("/usr/bin/godot")
        );

        // Toggle godot-mcp back ON
        toggle_mcp_server_in_paths("godot-mcp", true, &paths).unwrap();
        let servers_re = collect_mcp_servers_from_sources(&sources);
        assert!(servers_re.iter().find(|s| s.name == "godot-mcp").unwrap().enabled);
    }

    #[test]
    fn validates_safe_extension_and_skill_ids() {
        assert!(validate_safe_id("taucode.blockbench", "Extension ID").is_ok());
        assert!(validate_safe_id("my-ext_v2", "Extension ID").is_ok());

        for bad in [
            "",
            ".",
            "..",
            "../Desktop",
            "..\\Desktop",
            "foo/../bar",
            ".hidden",
            "trailing.",
            "a/b",
            "a\\b",
            "C:\\Users\\victim",
            "id with spaces",
        ] {
            assert!(
                validate_safe_id(bad, "Extension ID").is_err(),
                "expected '{}' to be rejected",
                bad
            );
        }
    }

    #[test]
    fn resolves_only_contained_relative_paths() {
        let base = Path::new("/tmp/ext");
        assert_eq!(
            resolve_contained_path(base, "assets/icon-dark.svg"),
            Some(base.join("assets/icon-dark.svg"))
        );
        assert_eq!(
            resolve_contained_path(base, "./skills/my-skill"),
            Some(base.join("./skills/my-skill"))
        );
        for bad in [
            "",
            ".",
            "./",
            "../secret",
            "assets/../../secret",
            "..\\..\\Windows\\System32",
            "/etc/passwd",
        ] {
            assert!(
                resolve_contained_path(base, bad).is_none(),
                "expected '{}' to be rejected",
                bad
            );
        }
    }
}

