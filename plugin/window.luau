-- Tern Themes: each theme is a CSS look (dark and light). Switching one copies its CSS files to
-- Tern's themes folder and sets theme_dark/theme_light. The site at tern-themes is the shop
-- window; this is the part that wears the theme.

local THEMES_DIR = tern.plugin.dir .. "/themes"
local INDEX_FILE = tern.plugin.dir .. "/index.json"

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

-- index.json carries id, name and css for every bundled theme; reading it once keeps the
-- command handler within Tern's 50 ms budget.
local cached: { any }? = nil
local function load_themes(): { any }
	if cached then
		return cached
	end
	local ok, list = pcall(function()
		return tern.json.decode(tern.fs.read(INDEX_FILE))
	end)
	if ok and type(list) == "table" then
		cached = list
		return list
	end
	return {}
end

local function ensure_themes_dir(): string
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

local function remember(id: string)
	tern.kv.set("current", id)
end

local function current(): string?
	local ok, id = pcall(function()
		return tern.kv.get("current")
	end)
	if ok and type(id) == "string" then
		return id
	end
	return nil
end

local function find(id: string): any
	for _, manifest in ipairs(load_themes()) do
		if manifest.id == id then
			return manifest
		end
	end
	return nil
end

-- Writes the theme's CSS now; Tern's theme watcher picks new CSS files up within about a second,
-- and only then do `theme_dark`/`theme_light` accept the name. Retry briefly.
local function apply_look(cx: any, manifest: any, tries: number)
	local ok, err = pcall(function()
		cx.settings:set_many({
			theme_dark = manifest.id,
			theme_light = manifest.id,
		})
	end)
	if ok then
		cx:toast("success", manifest.name, "Theme applied")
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
	remember(manifest.id)
	-- Tern lists the new file at once but only accepts its name for `theme_dark`/`theme_light`
	-- after the theme watcher has loaded it, about a second later. Retry until it accepts.
	apply_look(cx, manifest, 20)
end

local function choose(cx: any, themes: { any })
	if #themes == 0 then
		cx:toast("info", "No theme matches", "Try a shorter name")
		return
	end
	local active = current()
	local items = {}
	for _, manifest in ipairs(themes) do
		table.insert(items, {
			label = manifest.name,
			detail = (manifest.css and manifest.css.light and "dark and light" or "single look") .. (manifest.id == active and " · current" or ""),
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

-- Tern's picker shows the first 200 rows and filters as you type across all of them.
local function pick_theme(cx: any)
	local themes = load_themes()
	if #themes == 0 then
		cx:toast("error", "No themes found", "Expected bundled themes in " .. THEMES_DIR)
		return
	end
	choose(cx, themes)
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
	apply(cx, themes[(at % #themes) + 1])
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
