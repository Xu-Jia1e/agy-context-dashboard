"""Dependency-free Antigravity Dashboard installer, switch, uninstaller and packager."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import zipfile
from functools import wraps

_INITIAL_SOURCE_LEXICAL = Path(__file__).expanduser().absolute().parent
_INITIAL_SOURCE_RESOLVED = Path(__file__).resolve().parent
SOURCE = _INITIAL_SOURCE_RESOLVED


def _load_local_module(name, path):
    prev = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        spec = importlib.util.spec_from_file_location(name, path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
    finally:
        sys.dont_write_bytecode = prev


_paths_module = _load_local_module('pulse_paths', SOURCE / 'compat' / 'platform_paths.py')
_paths = _paths_module.platform_paths()
HOME = _paths['home']
LOCAL = _paths['local']
PLUGIN = HOME / '.gemini' / 'config' / 'plugins' / 'antigravity-pulse'
CONFIG = HOME / '.gemini' / 'config' / 'config.json'
SETTINGS = _paths['settings']
APP = _paths['app']
BACKUPS = _paths['backups']
RUNTIME_FILES = ('assets', 'compat', 'sidecars', 'plugin.json')
DIST_FILES = ('plugin.json', 'assets', 'sidecars', 'compat', 'manage.py', 'install.ps1',
              'uninstall.ps1', 'README.md', 'LICENSE', 'CHANGELOG.md', 'COMPATIBILITY.md', 'package.json',
              '.gitignore', '.gitattributes', 'tests', 'tools')
IGNORED = {'__pycache__', '.data', 'node_modules', '.git', 'dist', 'data', 'history-v1', 'usage-v1', 'sdk'}
INSTALL_IGNORED = (*IGNORED, '*.pyc', '*.log', 'tests', '*.test.mjs', 'toolbar-preview.html')


MIXED_SOURCE_MARKERS = ('manage.py', '.git', 'install.ps1')
RESERVED_PLUGIN_ENTRIES = frozenset({
    '.antigravity-pulse-update-transaction',
    '.antigravity-pulse-update-backups',
    '.antigravity-pulse-update.lock',
})


def _python_cmd():
    return 'python' if sys.platform == 'win32' else 'python3'


def _load_update_lock():
    return _load_local_module('pulse_update_lock', SOURCE / 'compat' / 'update-lock.py')


def _containment_relation(candidate, root):
    cand_path = Path(candidate)
    root_path = Path(root)
    cand_norm = Path(os.path.normcase(str(cand_path)))
    root_norm = Path(os.path.normcase(str(root_path)))
    if cand_norm == root_norm:
        return 'equal'
    if cand_norm.is_relative_to(root_norm):
        return 'descendant'
    try:
        root_stat = root_path.stat()
    except OSError:
        return None
    try:
        if os.path.samestat(cand_path.stat(), root_stat):
            return 'equal'
    except OSError:
        pass
    for ancestor in cand_path.parents:
        try:
            if os.path.samestat(ancestor.stat(), root_stat):
                return 'descendant'
        except OSError:
            continue
    return None


def _path_within(candidate, root):
    return _containment_relation(candidate, root) is not None


def _source_candidates():
    source_abs = Path(SOURCE).expanduser().absolute()
    candidates = [source_abs]
    try:
        resolved = source_abs.resolve()
        if resolved not in candidates:
            candidates.append(resolved)
    except OSError:
        pass
    if source_abs == _INITIAL_SOURCE_RESOLVED and _INITIAL_SOURCE_LEXICAL not in candidates:
        candidates.insert(0, _INITIAL_SOURCE_LEXICAL)
    return candidates


def _plugins_roots():
    lexical = PLUGIN.parent.expanduser().absolute()
    roots = [lexical]
    if lexical.exists():
        try:
            resolved = lexical.resolve()
            if resolved not in roots:
                roots.append(resolved)
        except OSError:
            pass
    return roots


def _validate_source_outside_plugins():
    plugins_roots = _plugins_roots()
    py = _python_cmd()
    for candidate in _source_candidates():
        for root in plugins_roots:
            relation = _containment_relation(candidate, root)
            if relation == 'equal':
                raise RuntimeError(
                    f'Source or archive files were placed directly inside the shared Antigravity plugins root '
                    f'({PLUGIN.parent}). Do NOT move or delete {PLUGIN.parent} as a whole—keep other installed '
                    f'plugins in place, extract or clone a fresh copy into a standalone folder outside '
                    f'{PLUGIN.parent} (for example ~/src/agy-context-dashboard), remove only this project\'s '
                    f'misplaced files from {PLUGIN.parent}, and run `{py} manage.py install` from the standalone folder.'
                )
            if relation == 'descendant':
                raise RuntimeError(
                    f'Source or extracted directory ({candidate}) must not live inside the Antigravity plugins directory '
                    f'({PLUGIN.parent}). Quit Antigravity, move the entire folder outside {PLUGIN.parent} '
                    f'(for example ~/src/agy-context-dashboard), and run `{py} manage.py install` from there.'
                )


def _has_mixed_source_markers(directory):
    if not directory.exists():
        return False
    if any((directory / marker).exists() for marker in MIXED_SOURCE_MARKERS):
        return True
    runtime_set = set(RUNTIME_FILES)
    try:
        with os.scandir(directory) as entries:
            children = list(entries)
    except OSError:
        return True
    child_markers = (*MIXED_SOURCE_MARKERS, 'plugin.json')
    for child in children:
        if child.name in runtime_set:
            continue
        child_path = directory / child.name
        try:
            if not child.is_dir(follow_symlinks=False):
                continue
        except OSError:
            return True
        if any((child_path / marker).exists() for marker in child_markers):
            return True
        walk_error = False
        def _on_walk_error(_err):
            nonlocal walk_error
            walk_error = True
        visited = 0
        for _root_dir, dirs, files in os.walk(child_path, followlinks=False, onerror=_on_walk_error):
            if walk_error or any(m in files or m in dirs for m in child_markers):
                return True
            visited += 1
            if visited >= 64:
                return True
        if walk_error:
            return True
    return False


def _ensure_clean_canonical_target(action):
    if _has_mixed_source_markers(PLUGIN) or (PLUGIN.exists() and any(_path_within(c, PLUGIN) for c in _source_candidates())):
        py = _python_cmd()
        next_cmd = 'uninstall' if action == 'uninstall' else 'install'
        raise RuntimeError(
            f'Plugin directory ({PLUGIN}) contains repository or archive source files (such as manage.py or .git); '
            f'refusing to {action} over a source directory. Fully quit Antigravity, move {PLUGIN} intact to a '
            f'standalone folder outside {PLUGIN.parent}, and run `{py} manage.py {next_cmd}` from there.'
        )


def _is_canonical_plugin_entry(entry, plugins_dir, lock_mod, canonical_lstat):
    if entry.name == PLUGIN.name or (os.name == 'nt' and entry.name.lower() == PLUGIN.name.lower()):
        return True
    if canonical_lstat is None:
        return False
    entry_path = plugins_dir / entry.name
    if lock_mod.linked(entry_path) or lock_mod.linked(PLUGIN):
        return False
    try:
        return os.path.samestat(entry.stat(follow_symlinks=False), canonical_lstat)
    except OSError:
        return False


def _scan_plugin_conflicts(strict=False):
    plugins_dir = PLUGIN.parent
    if not plugins_dir.exists() and not plugins_dir.is_symlink():
        return [], []
    lock_mod = _load_update_lock()
    try:
        canonical_lstat = PLUGIN.lstat()
    except OSError:
        canonical_lstat = None
    conflicts, warnings = [], []
    try:
        with os.scandir(plugins_dir) as entries:
            items = list(entries)
    except OSError as error:
        if strict:
            raise RuntimeError(f'Cannot inspect plugins directory ({plugins_dir}): {error}') from error
        return [], [f'{plugins_dir}: {error}']
    for entry in items:
        if entry.name in RESERVED_PLUGIN_ENTRIES or _is_canonical_plugin_entry(entry, plugins_dir, lock_mod, canonical_lstat):
            continue
        entry_path = plugins_dir / entry.name
        try:
            if not entry.is_dir(follow_symlinks=True):
                continue
        except PermissionError as error:
            warnings.append(f'{entry_path}: {error}')
            continue
        except OSError:
            continue
        manifest = entry_path / 'plugin.json'
        try:
            info = manifest.lstat()
        except FileNotFoundError:
            continue
        except PermissionError as error:
            warnings.append(f'{manifest}: {error}')
            continue
        except OSError:
            continue
        if not (info.st_mode & 0o170000 == 0o100000) or info.st_size > 65536:
            continue
        try:
            payload = json.loads(manifest.read_text(encoding='utf-8-sig'))
        except PermissionError as error:
            warnings.append(f'{manifest}: {error}')
            continue
        except (OSError, ValueError):
            continue
        if isinstance(payload, dict) and payload.get('name') == 'antigravity-pulse':
            conflicts.append(str(entry_path))
    conflicts = sorted(conflicts)
    warnings = sorted(warnings)
    if strict and not conflicts and warnings:
        raise RuntimeError(
            'Cannot verify plugin directory state because one or more entries could not be read: '
            + '; '.join(warnings)
        )
    return conflicts, warnings


def _reject_conflicting_plugins(action):
    conflicts, _ = _scan_plugin_conflicts(strict=True)
    if conflicts:
        joined = ', '.join(conflicts)
        raise RuntimeError(
            f'Duplicate plugin directory declaring "antigravity-pulse" found under {PLUGIN.parent}: {joined}. '
            f'Refusing to {action} while a shadow copy can override {PLUGIN}. '
            f'Quit Antigravity, move any source/extracted folder outside {PLUGIN.parent} (or remove duplicate copies), then retry.'
        )


def lifecycle_operation(function):
    @wraps(function)
    def locked(*args, **kwargs):
        module = _load_update_lock()
        with module.lifecycle_lock(PLUGIN):
            transaction = PLUGIN.parent / '.antigravity-pulse-update-transaction'
            if (transaction / 'journal.json').exists():
                raise RuntimeError('An interrupted update requires recovery. Run the saved recover.py helper before installing or uninstalling.')
            return function(*args, **kwargs)
    return locked

def json_read(file, default=None):
    if not file.exists():
        return {} if default is None else default
    return json.loads(file.read_text(encoding='utf-8-sig'))

def atomic_json(file, value):
    file.parent.mkdir(parents=True, exist_ok=True)
    temporary = file.with_name(file.name + '.tmp')
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    os.replace(temporary, file)

def _same_directory(first, second):
    if first == second:
        return True
    try:
        return os.path.samestat(Path(first).stat(), Path(second).stat())
    except OSError:
        return False


def own_plugin():
    lock_mod = _load_update_lock()
    if lock_mod.linked(PLUGIN) or (PLUGIN.exists() and not _same_directory(PLUGIN.resolve().parent, PLUGIN.parent.resolve())):
        raise RuntimeError('Plugin destination must be a regular directory inside the customization root.')
    if PLUGIN.exists() and json_read(PLUGIN / 'plugin.json').get('name') != 'antigravity-pulse':
        raise RuntimeError('Destination is not an Antigravity Dashboard installation; refusing to overwrite it.')

def _write_enabled_state(enabled):
    if not (PLUGIN / 'plugin.json').exists():
        raise RuntimeError('Install Antigravity Dashboard before changing its state.')
    config = json_read(CONFIG)
    entry = config.setdefault('plugins', {}).setdefault('antigravity-pulse', {})
    entry['enabled'] = bool(enabled)
    atomic_json(CONFIG, config)
    settings = json_read(SETTINGS)
    settings['enabled'] = bool(enabled)
    atomic_json(SETTINGS, settings)
    print('Antigravity Dashboard enabled.' if enabled else 'Antigravity Dashboard disabled; the toolbar hides on its next poll.')


def _apply_enabled(enabled):
    own_plugin()
    _write_enabled_state(enabled)


def set_enabled(enabled, _source_checked=False):
    if enabled and not _source_checked:
        _validate_source_outside_plugins()
    own_plugin()
    if enabled:
        _ensure_clean_canonical_target('enable')
        _reject_conflicting_plugins('enable')
    _write_enabled_state(enabled)


@lifecycle_operation
def _enable_locked():
    return set_enabled(True, _source_checked=True)


def enable():
    _validate_source_outside_plugins()
    return _enable_locked()


@lifecycle_operation
def disable():
    return set_enabled(False)


def launch_config():
    return _load_local_module('pulse_launch_config', SOURCE / 'compat' / 'launch_config.py')


def desktop_launcher():
    return _load_local_module('pulse_desktop_launcher', SOURCE / 'compat' / 'desktop_launcher.py')


def sidecar_runtime():
    return _load_local_module('pulse_sidecar_runtime', SOURCE / 'compat' / 'sidecar_runtime.py')


def _current_profile():
    if os.environ.get('AG_PULSE_PROFILE'):
        return Path(os.environ['AG_PULSE_PROFILE']).expanduser()
    saved_profile = json_read(SETTINGS).get('profile')
    if isinstance(saved_profile, str) and saved_profile.strip():
        return Path(saved_profile.strip()).expanduser()
    if HOME == _paths['home'] and LOCAL == _paths['local']:
        return _paths['profile']
    return _paths_module.platform_paths(home=HOME, env={})['profile']


def _sidecar_data_dir():
    override = os.environ.get('ANTIGRAVITY_EXECUTABLE_DATA_DIR', '').strip()
    if HOME == _paths['home'] and override:
        return Path(override).expanduser()
    return HOME / '.gemini' / 'antigravity' / 'sidecar_data' / 'antigravity-pulse' / 'panel' / 'data'


def _is_sidecar_process(pid):
    try:
        if sys.platform == 'win32':
            result = subprocess.run(
                ['powershell', '-NoProfile', '-Command',
                 f"(Get-CimInstance Win32_Process -Filter 'ProcessId={int(pid)}').CommandLine"],
                capture_output=True, text=True, timeout=3, check=False,
            )
            cmdline = result.stdout or ''
            return result.returncode == 0 and 'main.mjs' in cmdline
        result = subprocess.run(
            ['ps', '-ww', '-p', str(int(pid)), '-o', 'command='],
            capture_output=True, text=True, timeout=2, check=False,
        )
        cmdline = result.stdout or ''
        lower = cmdline.lower()
        return (
            result.returncode == 0
            and 'main.mjs' in cmdline
            and ('sidecar_sdk' in cmdline or 'antigravity' in lower or 'node' in lower)
        )
    except (OSError, subprocess.SubprocessError, ValueError):
        return False


def restart_active_sidecar():
    marker = _sidecar_data_dir() / 'active-sidecar.json'
    try:
        record = json.loads(marker.read_text(encoding='utf-8-sig'))
        pid = int(record.get('pid') or 0)
    except Exception:
        return False
    if pid <= 0 or pid == os.getpid() or not _is_sidecar_process(pid):
        return False
    try:
        os.kill(pid, signal.SIGTERM)
        return True
    except OSError:
        return False


def _install_locked(panel_only=False, with_launcher=False):
    own_plugin()
    _ensure_clean_canonical_target('install')
    _reject_conflicting_plugins('install')
    config = json_read(CONFIG)
    if not isinstance(config, dict) or not isinstance(config.get('plugins', {}), dict):
        raise RuntimeError('Existing customization configuration has an incompatible shape.')
    if not panel_only or with_launcher:
        if not APP.is_file():
            raise RuntimeError('Antigravity desktop app not found. Use --app-path /path/to/resources/app.asar for a custom installation. See COMPATIBILITY.md.')
    PLUGIN.mkdir(parents=True, exist_ok=True)
    sr = sidecar_runtime()
    installed_sidecar = PLUGIN / 'sidecars' / 'panel' / 'sidecar.json'
    existing_sidecar = sr.read_sidecar_config(installed_sidecar)
    for subdir in ('assets', 'compat', 'sidecars'):
        target_dir = PLUGIN / subdir
        source_dir = SOURCE / subdir
        if target_dir.exists() and (not source_dir.exists() or source_dir.resolve() != target_dir.resolve()):
            shutil.rmtree(target_dir, ignore_errors=True)
    for name in RUNTIME_FILES:
        source, target = SOURCE / name, PLUGIN / name
        if source.resolve() == target.resolve():
            continue
        if source.is_dir():
            shutil.copytree(source, target, dirs_exist_ok=True,
                            ignore=shutil.ignore_patterns(*INSTALL_IGNORED))
        else:
            shutil.copy2(source, target)
    source_sidecar = SOURCE / 'sidecars' / 'panel' / 'sidecar.json'
    sidecar_result = {'patched': False, 'warning': None}
    if installed_sidecar.is_file() and (not source_sidecar.exists() or source_sidecar.resolve() != installed_sidecar.resolve()):
        sidecar_result = sr.adapt_sidecar_file(
            installed_sidecar,
            existing_config=existing_sidecar,
            home=HOME,
            target=PLUGIN,
            app_path=APP if APP.is_file() else None,
        )
    if sidecar_result.get('patched'):
        encoding = getattr(sys.stdout, 'encoding', None) or 'utf-8'
        safe_cmd = str(sidecar_result['command']).encode(encoding, errors='backslashreplace').decode(encoding)
        print(f"Configured installed sidecar runtime ({sidecar_result['reason']}): {safe_cmd}")
    elif sidecar_result.get('warning'):
        print(f"Warning: {sidecar_result['warning']}", file=sys.stderr)
    settings = json_read(SETTINGS)
    settings.update({'inline': not panel_only, 'mode': 'runtime'})
    if APP.is_file():
        settings['appResources'] = str(APP.parent)
    if os.environ.get('AG_PULSE_PROFILE'):
        settings['profile'] = str(_paths['profile'])
    lc = launch_config()
    launch_result = {'configured': False, 'supported': False, 'entrypoints': []}
    if not panel_only:
        launch_result, managed = lc.configure_desktop_launch(home=HOME, local=LOCAL, managed=settings.get('managedLaunch'))
    else:
        managed = lc.remove_desktop_launch(home=HOME, local=LOCAL, managed=settings.get('managedLaunch'))
    if managed:
        settings['managedLaunch'] = managed
    else:
        settings.pop('managedLaunch', None)
    atomic_json(SETTINGS, settings)
    _apply_enabled(True)
    if restart_active_sidecar():
        print('Restarted active plugin sidecar so updated UI/runtime code takes effect immediately.')
    host = lc.inspect_host_archive(APP)
    print('Installed:', PLUGIN)
    if not panel_only and launch_result['configured']:
        print('Configured Antigravity launch entry points with loopback debugging flags:', ', '.join(launch_result['entrypoints']))
        print('Fully quit and reopen Antigravity from your shortcut/launcher to start the plugin runtime. App updates no longer overwrite the inline adapter.')
    elif not panel_only and host['requiresDebugFlag']:
        print('Note: Antigravity', host['version'] or '2.33+', 'requires --remote-debugging-port=0 --remote-debugging-address=127.0.0.1 for the inline widget.')
        py = _python_cmd()
        print(f'Auto-relaunch recovery is enabled by default for inline installs, or run `{py} manage.py install-launcher` / `{py} manage.py launch`.')
    else:
        print('Fully quit and reopen Antigravity to start the plugin runtime. App updates no longer overwrite the inline adapter.')
    if with_launcher:
        launcher_result = desktop_launcher().install_launcher(HOME, LOCAL, APP)
        print('Desktop debug launcher installed:', launcher_result['path'])


def install(panel_only=False, with_launcher=False):
    _validate_source_outside_plugins()
    return lifecycle_operation(_install_locked)(
        panel_only=panel_only,
        with_launcher=with_launcher,
    )


def install_launcher():
    if not APP.is_file():
        raise RuntimeError('Antigravity desktop app not found. Use --app-path /path/to/resources/app.asar for a custom installation. See COMPATIBILITY.md.')
    result = desktop_launcher().install_launcher(HOME, LOCAL, APP)
    print('Desktop debug launcher installed:', result['path'])
    return result


def uninstall_launcher():
    result = desktop_launcher().uninstall_launcher(HOME, LOCAL)
    if result['removed']:
        print('Desktop debug launcher removed:', result['path'])
    else:
        print('Desktop debug launcher is not installed.')
    return result


def launch(workspace=None, exe=None, relaunch=False, extra_args=(), spawn=None):
    if workspace is None and exe is None and spawn is None:
        if not APP.is_file():
            raise RuntimeError('Antigravity desktop app not found. Use --app-path /path/to/resources/app.asar for a custom installation. See COMPATIBILITY.md.')
        result = desktop_launcher().launch_desktop(APP, relaunch=relaunch, extra_args=extra_args)
        print('Launched Antigravity with debug port enabled:', result['executable'])
        return result
    if relaunch:
        if not APP.is_file():
            raise RuntimeError('Antigravity desktop app not found. Use --app-path /path/to/resources/app.asar for a custom installation. See COMPATIBILITY.md.')
        tail = [*extra_args]
        if workspace is not None:
            tail.append(str(Path(workspace).expanduser().resolve()))
        result = desktop_launcher().launch_desktop(APP, relaunch=True, extra_args=tail)
        print('Launched Antigravity with debug port enabled:', result['executable'])
        return result
    lc = launch_config()
    if exe is not None:
        executable = Path(exe).expanduser().resolve()
        if not executable.is_file():
            raise RuntimeError(f'Antigravity desktop executable not found: {executable}')
    else:
        executable = lc.desktop_executable(APP)
        if executable is None or not executable.is_file():
            raise RuntimeError('Antigravity desktop app not found. Use --exe /path/to/Antigravity or --app-path /path/to/resources/app.asar.')
    env = dict(os.environ)
    env.pop('ELECTRON_RUN_AS_NODE', None)
    args = [str(executable), *lc.DEBUG_ARGS, *extra_args]
    if workspace is not None:
        args.append(str(Path(workspace).expanduser().resolve()))
    options = dict(env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if sys.platform == 'win32':
        options['creationflags'] = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
    else:
        options['start_new_session'] = True
    process = (spawn or subprocess.Popen)(args, **options)
    print('Launched Antigravity with loopback debugging flags:', executable)
    return process

@lifecycle_operation
def uninstall():
    own_plugin()
    _ensure_clean_canonical_target('uninstall')
    remaining_shadows, _ = _scan_plugin_conflicts(strict=False)
    settings = json_read(SETTINGS)
    lc = launch_config()
    try:
        managed = lc.remove_desktop_launch(home=HOME, local=LOCAL, managed=settings.get('managedLaunch'))
    except (OSError, subprocess.CalledProcessError) as error:
        print(f'Warning: could not revert launch entry points ({error})', file=sys.stderr)
        managed = {}
    if PLUGIN.exists():
        _apply_enabled(False)
        settings = json_read(SETTINGS)
        settings['enabled'] = False
        if managed:
            settings['managedLaunch'] = managed
        else:
            settings.pop('managedLaunch', None)
        atomic_json(SETTINGS, settings)
        resolved = PLUGIN.resolve()
        expected_parent = PLUGIN.parent.resolve()
        if _load_update_lock().linked(PLUGIN) or not _same_directory(resolved.parent, expected_parent) or resolved.name.lower() != 'antigravity-pulse':
            raise RuntimeError('Plugin target is outside the expected directory; refusing to delete it.')
        shutil.rmtree(resolved)
    else:
        settings['enabled'] = False
        if managed:
            settings['managedLaunch'] = managed
        else:
            settings.pop('managedLaunch', None)
        atomic_json(SETTINGS, settings)
    launcher_mod = desktop_launcher()
    if launcher_mod.inspect_launcher(HOME, LOCAL)['installed']:
        launcher_result = launcher_mod.uninstall_launcher(HOME, LOCAL)
        print('Desktop debug launcher removed:', launcher_result['path'])
    print('Antigravity Dashboard removed. Backups and diagnostic logs are retained for recovery.')
    if remaining_shadows:
        print(
            'Note: duplicate plugin directory entry still present under '
            f'{PLUGIN.parent} and not deleted automatically: ' + ', '.join(remaining_shadows)
            + '. Move or remove it manually before reopening Antigravity so the host does not reload a shadow copy.'
        )
    print('Fully quit and reopen Antigravity to unload the UI adapter.')

def status():
    installed = (PLUGIN / 'plugin.json').is_file()
    enabled = installed and json_read(CONFIG).get('plugins', {}).get('antigravity-pulse', {}).get('enabled', True)
    mixed_source = _has_mixed_source_markers(PLUGIN)
    conflicts, scan_warnings = _scan_plugin_conflicts(strict=False)
    health_file = _sidecar_data_dir() / 'integration-state.json'
    lc = launch_config()
    host = lc.inspect_host_archive(APP)
    debug_port_available = (_current_profile() / 'DevToolsActivePort').is_file()
    try:
        launcher_state = desktop_launcher().inspect_launcher(HOME, LOCAL)
    except Exception as error:
        launcher_state = {'error': str(error)}
    saved_settings = json_read(SETTINGS)
    payload = {
        'installed': installed,
        'enabled': bool(enabled),
        'pluginDirectory': str(PLUGIN),
        'conflictingPluginDirectories': conflicts,
        'mixedSourceInPluginDirectory': mixed_source,
        'integrationMode': saved_settings.get('mode', 'runtime'),
        'hostVersion': host['version'],
        'hostRequiresDebugFlag': host['requiresDebugFlag'],
        'launchConfiguration': lc.inspect_desktop_launch(home=HOME, local=LOCAL),
        'inlineIntegration': json_read(health_file, None),
        'debugPortAvailable': debug_port_available,
        'launcher': launcher_state,
    }
    if scan_warnings:
        payload['pluginScanWarnings'] = scan_warnings
    if conflicts or mixed_source:
        py = _python_cmd()
        hints = []
        if mixed_source:
            hints.append(
                f'{PLUGIN} contains source/archive files; quit Antigravity and move that folder intact outside {PLUGIN.parent}.'
            )
        if conflicts:
            hints.append(
                f'Move or remove duplicate plugin folder(s) under {PLUGIN.parent}: {", ".join(conflicts)}.'
            )
        hints.append(f'Then run `{py} manage.py install` from your external source folder and fully restart Antigravity.')
        payload['pluginConflictHint'] = ' '.join(hints)
    if not debug_port_available:
        py = _python_cmd()
        payload['debugPortHint'] = (
            'Antigravity 2.33+ requires --remote-debugging-port=0 --remote-debugging-address=127.0.0.1 '
            f"for the inline toolbar. Run '{py} manage.py install-launcher' or '{py} manage.py launch --relaunch'."
        )
    print(json.dumps(payload, indent=2))

def package(output=None):
    version = json_read(SOURCE / 'plugin.json')['version']
    output = Path(output) if output else SOURCE / 'dist' / f'antigrative-dashboard-{version}.zip'
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as bundle:
        for name in DIST_FILES:
            path = SOURCE / name
            if not path.exists():
                raise RuntimeError(f'Required release file missing: {name}')
            files = sorted(path.rglob('*')) if path.is_dir() else [path]
            for file in files:
                if not file.is_file() or any(p in IGNORED for p in file.relative_to(SOURCE).parts):
                    continue
                if file.suffix in {'.log', '.pyc'}:
                    continue
                bundle.write(file, Path('antigrative-dashboard') / file.relative_to(SOURCE))
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    output.with_suffix('.zip.sha256').write_text(f'{digest}  {output.name}\n', encoding='utf-8')
    print('Package:', output)
    print('SHA256:', digest)

def main():
    global APP
    parser = argparse.ArgumentParser(description='Antigravity Dashboard lifecycle manager')
    sub = parser.add_subparsers(dest='action', required=True)
    p = sub.add_parser('install')
    p.add_argument('--panel-only', action='store_true')
    p.add_argument('--app-path', type=Path, help='Path to the desktop app resources/app.asar for a custom installation')
    p.add_argument('--with-launcher', action='store_true', help='Also install a desktop debug-port launcher shortcut')
    for action in ('enable', 'disable', 'uninstall'): sub.add_parser(action)
    p = sub.add_parser('status')
    p.add_argument('--app-path', type=Path, help='Path to the desktop app resources/app.asar for a custom installation')
    p = sub.add_parser('install-launcher', help='Install a desktop launcher shortcut that enables the loopback debug port')
    p.add_argument('--app-path', type=Path, help='Path to the desktop app resources/app.asar for a custom installation')
    sub.add_parser('uninstall-launcher', help='Remove the desktop debug-port launcher shortcut')
    p = sub.add_parser('launch', help='Launch Antigravity desktop with the loopback debug port enabled')
    p.add_argument('--relaunch', '--restart', action='store_true', help='Quit any running Antigravity instance before launching')
    p.add_argument('--exe', type=Path, help='Path to the Antigravity Desktop executable')
    p.add_argument('--workspace', type=Path, help='Optional workspace path to open')
    p.add_argument('--app-path', type=Path, help='Path to the desktop app resources/app.asar for a custom installation')
    p = sub.add_parser('package'); p.add_argument('--output')
    args = parser.parse_args()
    if getattr(args, 'app_path', None):
        APP = args.app_path.expanduser().resolve()
    try:
        if args.action == 'install':
            install(args.panel_only, with_launcher=args.with_launcher)
        elif args.action == 'install-launcher': install_launcher()
        elif args.action == 'uninstall-launcher': uninstall_launcher()
        elif args.action == 'launch': launch(workspace=args.workspace, exe=args.exe, relaunch=args.relaunch)
        elif args.action == 'enable': enable()
        elif args.action == 'disable': disable()
        elif args.action == 'uninstall': uninstall()
        elif args.action == 'status': status()
        elif args.action == 'package': package(args.output)
    except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError) as error:
        print(f'Antigravity Dashboard: {error}', file=sys.stderr)
        return 1
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
