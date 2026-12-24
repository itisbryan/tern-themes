-- Tern Themes: each theme is a CSS look (dark and light) plus a wallpaper. Switching one applies
-- the CSS to Tern's themes folder, sets theme_dark/theme_light, and points Tern's native
-- background setting at the theme's image. The site at tern-themes is the shop window; this is
-- the part that wears the theme.

local THEMES_DIR = tern.plugin.dir .. "/themes"

local function config_dir(): string
	local env = tern.getenv("TERN_CONFIG_DIR")
	if env and env ~= "" then
		return env:gsub("/+$", "")
	end
	local home = tern.getenv("HOME") or ""
	if tern.runtime.os == "windows" then
		return (tern.getenv("APPDATA") or home) .. "\\Tern"
	elseif tern.runtime.os == "macos" then
		return home .. "/Library/Application Support/Tern"
	end
	local xdg = tern.getenv("XDG_CONFIG_HOME")
	if xdg and xdg ~= "" then
		return xdg:gsub("/+$", "") .. "/tern"
	end
	return home .. "/.config/tern"
end

local function themes_dir(): string
	return config_dir() .. "/themes"
end

local function load_themes(): { any }
	local out = {}
	for _, id in ipairs(tern.fs.list(THEMES_DIR)) do
		local path = THEMES_DIR .. "/" .. id .. "/theme.json"
		if tern.fs.exists(path) then
			local ok, manifest = pcall(function()
				return tern.json.decode(tern.fs.read(path))
			end)
			if ok and type(manifest) == "table" then
				table.insert(out, manifest)
			end
		end
	end
	return out
end

local function ensure_themes_dir()
	local dir = themes_dir()
	if not tern.fs.exists(dir) then
		tern.fs.mkdir(dir)
	end
	return dir
end

-- Copies a theme's CSS files into Tern's themes folder under the look names Tern reads
-- (`dark-<id>.css`, `light-<id>.css`), so the picker lists a theme called the manifest's name.
local function install(manifest: any)
	local dir = ensure_themes_dir()
	local from = THEMES_DIR .. "/" .. manifest.id
	for _, mode in ipairs({ "dark", "light" }) do
		local file = manifest.css and manifest.css[mode]
		if file then
			local css = tern.fs.read(from .. "/" .. file)
			tern.fs.write(dir .. "/" .. mode .. "-" .. manifest.id .. ".css", css)
		end
	end
end

-- Writes the theme's CSS and background now; Tern's theme watcher picks new CSS files up within
-- about a second, and only then does `theme_dark`/`theme_light` accept the name. Retry briefly.
local function remember(id: string)
	tern.kv.set("current", id)
end

local function apply_look(cx: any, manifest: any, tries: number)
	local ok, err = pcall(function()
		cx.settings:set_many({
			theme_dark = manifest.id,
			theme_light = manifest.id,
		})
	end)
	if ok then
		cx:toast("success", manifest.name, "Theme and wallpaper applied")
		return
	end
	if tries > 0 then
		tern.timer(350, function(next_cx)
			if next_cx then
				apply_look(next_cx, manifest, tries - 1)
			end
		end)
		return
	end
	cx:toast("error", manifest.name, tostring(err))
end

local function apply(cx: any, manifest: any)
	install(manifest)
	local image = manifest.background
	if image then
		cx.settings:set_many({
			background = {
				source = { file = THEMES_DIR .. "/" .. manifest.id .. "/" .. image },
				opacity = manifest.opacity or 45,
				interval = manifest.interval or 15,
				shuffle = manifest.shuffle ~= false,
				crossfade = manifest.crossfade ~= false,
				fade_ms = manifest.fade_ms or 1400,
			},
		})
	end
	remember(manifest.id)
	local known = false
	for _, name in ipairs(cx.settings:themes()) do
		if name == manifest.id then
			known = true
			break
		end
	end
	if known then
		apply_look(cx, manifest, 0)
	else
		apply_look(cx, manifest, 12)
	end
end

local function find(id: string): any
	for _, manifest in ipairs(load_themes()) do
		if manifest.id == id then
			return manifest
		end
	end
	return nil
end

local function current(): string?
	local ok, dark = pcall(function()
		return tern.kv.get("current")
	end)
	if ok and type(dark) == "string" then
		return dark
	end
	return nil
end

local function pick_theme(cx: any)
	local themes = load_themes()
	if #themes == 0 then
		cx:toast("error", "No themes found", "Expected bundled themes in " .. THEMES_DIR)
		return
	end
	local active = current()
	local items = {}
	for _, manifest in ipairs(themes) do
		table.insert(items, {
			label = manifest.name,
			detail = (manifest.background and "with wallpaper" or "colours only") .. (manifest.id == active and " · current" or ""),
			icon = "palette",
			current = manifest.id == active,
			id = manifest.id,
		})
	end
	cx:pick({ items = items, placeholder = "Switch theme", icon = "palette" })
		:next(function(item, _err, next_cx)
			if item and next_cx then
				local manifest = find(item.id)
				if manifest then
					apply(next_cx, manifest)
				end
			end
		end)
end

local function next_theme(cx: any)
	local themes = load_themes()
	if #themes == 0 then
		return
	end
	local active = current()
	local at = 0
	for index, manifest in ipairs(themes) do
		if manifest.id == active then
			at = index
			break
		end
	end
	local manifest = themes[(at % #themes) + 1]
	apply(cx, manifest)
end

tern.command({
	id = "switch",
	title = "Switch theme…",
	icon = "palette",
	keys = { "cmd+alt+shift+y" },
	run = pick_theme,
})

tern.command({
	id = "next",
	title = "Next theme",
	icon = "palette",
	run = next_theme,
})
