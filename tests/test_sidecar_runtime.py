"""Regressions for Windows non-ASCII / broken agy-node.cmd sidecar runtime adaptation."""
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]


def _load(name, relative):
    spec = importlib.util.spec_from_file_location(name, ROOT / relative)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


runtime = _load('test_sidecar_runtime_mod', 'compat/sidecar_runtime.py')
manager = _load('test_sidecar_manager_mod', 'manage.py')


class SidecarRuntimeResolverTests(unittest.TestCase):
    def test_non_windows_keeps_default_node_without_probing(self):
        probed = []
        result = runtime.resolve_sidecar_runtime(
            existing_config={'command': 'node'},
            platform='darwin',
            home='/Users/中文用户',
            probe=lambda cmd, env=None: probed.append((cmd, env)) or True,
            exists=lambda _p: True,
        )
        self.assertFalse(result['patched'])
        self.assertEqual(result['command'], 'node')
        self.assertEqual(result['reason'], 'non-windows')
        self.assertEqual(probed, [])

    def test_non_windows_preserves_valid_custom_command(self):
        result = runtime.resolve_sidecar_runtime(
            existing_config={'command': '/opt/homebrew/bin/node'},
            platform='darwin',
            home='/Users/demo',
            probe=lambda cmd, env=None: cmd == '/opt/homebrew/bin/node' and env is None,
            exists=lambda p: p == '/opt/homebrew/bin/node',
        )
        self.assertTrue(result['patched'])
        self.assertEqual(result['command'], '/opt/homebrew/bin/node')
        self.assertIsNone(result['env'])
        self.assertEqual(result['reason'], 'preserved')

    def test_windows_ascii_path_with_healthy_or_absent_shim_keeps_default_node(self):
        env = {
            'USERPROFILE': r'C:\Users\tester',
            'APPDATA': r'C:\Users\tester\AppData\Roaming',
            'LOCALAPPDATA': r'C:\Users\tester\AppData\Local',
            'ProgramFiles': r'C:\Program Files',
        }
        absent = runtime.resolve_sidecar_runtime(
            platform='win32',
            home=r'C:\Users\tester',
            env=env,
            exists=lambda _p: False,
            probe=lambda _c, _e=None: self.fail('should not probe when shim is absent'),
        )
        self.assertFalse(absent['patched'])
        self.assertEqual(absent['reason'], 'not-needed')

        shim = r'C:\Users\tester\AppData\Roaming\Antigravity\bin\agy-node.cmd'
        healthy = runtime.resolve_sidecar_runtime(
            platform='win32',
            home=r'C:\Users\tester',
            env=env,
            exists=lambda p: p.lower() == shim.lower(),
            probe=lambda cmd, _e=None: cmd.lower() == shim.lower(),
        )
        self.assertFalse(healthy['patched'])
        self.assertEqual(healthy['reason'], 'not-needed')

    def test_windows_non_ascii_prefers_ascii_node_over_non_ascii_node_and_skips_unsupported(self):
        env = {
            'USERPROFILE': r'C:\Users\张三',
            'APPDATA': r'C:\Users\张三\AppData\Roaming',
            'LOCALAPPDATA': r'C:\Users\张三\AppData\Local',
            'ProgramFiles': r'C:\Program Files',
            'PATH': r'C:\Users\张三\AppData\Roaming\Antigravity\bin;C:\OldNode;C:\Users\张三\scoop\shims;C:\Program Files\nodejs',
        }
        old_node = r'C:\OldNode\node.exe'
        zh_node = r'C:\Users\张三\scoop\shims\node.exe'
        ascii_node = r'C:\Program Files\nodejs\node.exe'
        existing = {old_node.lower(), zh_node.lower(), ascii_node.lower()}
        probed = []

        def fake_probe(cmd, extra_env=None):
            probed.append((cmd, extra_env))
            return cmd.lower() in (ascii_node.lower(), zh_node.lower())

        result = runtime.resolve_sidecar_runtime(
            platform='win32',
            home=r'C:\Users\张三',
            env=env,
            exists=lambda p: p.lower() in existing,
            probe=fake_probe,
        )
        self.assertTrue(result['patched'])
        self.assertEqual(result['command'], ascii_node)
        self.assertIsNone(result['env'])
        self.assertEqual(result['reason'], 'ascii-node')
        self.assertEqual(result['trigger'], 'non-ascii-path')
        self.assertEqual([c for c, _ in probed], [old_node, ascii_node])

    def test_windows_broken_agy_node_triggers_bypass_even_under_ascii_username(self):
        shim = r'C:\Users\tester\AppData\Roaming\Antigravity\bin\agy-node.cmd'
        ascii_node = r'C:\Program Files\nodejs\node.exe'
        env = {
            'USERPROFILE': r'C:\Users\tester',
            'APPDATA': r'C:\Users\tester\AppData\Roaming',
            'LOCALAPPDATA': r'C:\Users\tester\AppData\Local',
            'ProgramFiles': r'C:\Program Files',
        }
        existing = {shim.lower(), ascii_node.lower()}
        result = runtime.resolve_sidecar_runtime(
            platform='win32',
            home=r'C:\Users\tester',
            env=env,
            exists=lambda p: p.lower() in existing,
            probe=lambda cmd, _e=None: cmd.lower() == ascii_node.lower(),
        )
        self.assertTrue(result['patched'])
        self.assertEqual(result['command'], ascii_node)
        self.assertEqual(result['trigger'], 'broken-agy-node')
        self.assertEqual(result['reason'], 'ascii-node')

    def test_windows_non_ascii_without_standalone_node_falls_back_to_antigravity_electron(self):
        agy_exe = r'C:\Users\张三\AppData\Local\Programs\antigravity\Antigravity.exe'
        env = {
            'USERPROFILE': r'C:\Users\张三',
            'APPDATA': r'C:\Users\张三\AppData\Roaming',
            'LOCALAPPDATA': r'C:\Users\张三\AppData\Local',
            'ProgramFiles': r'C:\Program Files',
            'PATH': '',
        }
        result = runtime.resolve_sidecar_runtime(
            platform='win32',
            home=r'C:\Users\张三',
            env=env,
            exists=lambda p: p.lower() == agy_exe.lower(),
            probe=lambda cmd, extra_env=None: cmd.lower() == agy_exe.lower() and extra_env == {'ELECTRON_RUN_AS_NODE': '1'},
        )
        self.assertTrue(result['patched'])
        self.assertEqual(result['command'], agy_exe)
        self.assertEqual(result['env'], {'ELECTRON_RUN_AS_NODE': '1'})
        self.assertEqual(result['reason'], 'antigravity-electron')
        self.assertIsNone(result['warning'])

    def test_preserves_existing_custom_node_or_electron_and_falls_back_when_stale(self):
        custom_node = r'D:\Tools\Node24\node.exe'
        env = {
            'USERPROFILE': r'C:\Users\张三',
            'APPDATA': r'C:\Users\张三\AppData\Roaming',
            'LOCALAPPDATA': r'C:\Users\张三\AppData\Local',
            'ProgramFiles': r'C:\Program Files',
        }
        preserved = runtime.resolve_sidecar_runtime(
            existing_config={'command': custom_node},
            platform='win32',
            home=r'C:\Users\张三',
            env=env,
            exists=lambda p: p.lower() == custom_node.lower(),
            probe=lambda cmd, _e=None: cmd.lower() == custom_node.lower(),
        )
        self.assertTrue(preserved['patched'])
        self.assertEqual(preserved['command'], custom_node)
        self.assertEqual(preserved['reason'], 'preserved')

        agy_exe = r'C:\Users\张三\AppData\Local\Programs\antigravity\Antigravity.exe'
        preserved_electron = runtime.resolve_sidecar_runtime(
            existing_config={'command': agy_exe, 'env': {'ELECTRON_RUN_AS_NODE': '1'}},
            platform='win32',
            home=r'C:\Users\张三',
            env=env,
            exists=lambda p: p.lower() == agy_exe.lower(),
            probe=lambda cmd, extra_env=None: cmd.lower() == agy_exe.lower() and extra_env == {'ELECTRON_RUN_AS_NODE': '1'},
        )
        self.assertTrue(preserved_electron['patched'])
        self.assertEqual(preserved_electron['command'], agy_exe)
        self.assertEqual(preserved_electron['env'], {'ELECTRON_RUN_AS_NODE': '1'})
        self.assertEqual(preserved_electron['reason'], 'preserved')

        fallback_node = r'C:\Program Files\nodejs\node.exe'
        stale = runtime.resolve_sidecar_runtime(
            existing_config={'command': r'D:\Removed\node.exe'},
            platform='win32',
            home=r'C:\Users\张三',
            env=env,
            exists=lambda p: p.lower() == fallback_node.lower(),
            probe=lambda cmd, _e=None: cmd.lower() == fallback_node.lower(),
        )
        self.assertTrue(stale['patched'])
        self.assertEqual(stale['command'], fallback_node)
        self.assertEqual(stale['reason'], 'ascii-node')

    def test_adapt_sidecar_file_merges_env_without_clobbering_template_fields(self):
        with tempfile.TemporaryDirectory() as tmp:
            sidecar_file = Path(tmp) / 'sidecar.json'
            template = {
                'command': 'node',
                'args': ['--max-old-space-size=192', 'main.mjs'],
                'env': {'EXISTING_FLAG': 'true'},
                'restart_policy': 'always',
            }
            sidecar_file.write_text(json.dumps(template), encoding='utf-8')
            agy_exe = r'C:\Users\张三\AppData\Local\Programs\antigravity\Antigravity.exe'
            result = runtime.adapt_sidecar_file(
                sidecar_file,
                platform='win32',
                home=r'C:\Users\张三',
                env={'USERPROFILE': r'C:\Users\张三', 'APPDATA': r'C:\Users\张三\AppData\Roaming',
                     'LOCALAPPDATA': r'C:\Users\张三\AppData\Local', 'PATH': ''},
                exists=lambda p: p.lower() == agy_exe.lower(),
                probe=lambda cmd, extra_env=None: cmd.lower() == agy_exe.lower() and extra_env == {'ELECTRON_RUN_AS_NODE': '1'},
            )
            self.assertTrue(result['patched'])
            written = json.loads(sidecar_file.read_text(encoding='utf-8'))
            self.assertEqual(written['command'], agy_exe)
            self.assertEqual(written['args'], ['--max-old-space-size=192', 'main.mjs'])
            self.assertEqual(written['env'], {'EXISTING_FLAG': 'true', 'ELECTRON_RUN_AS_NODE': '1'})
            self.assertEqual(written['restart_policy'], 'always')

    def test_reports_warning_when_no_runtime_is_available(self):
        result = runtime.resolve_sidecar_runtime(
            platform='win32',
            home=r'C:\Users\张三',
            env={'USERPROFILE': r'C:\Users\张三', 'APPDATA': r'C:\Users\张三\AppData\Roaming', 'PATH': ''},
            exists=lambda _p: False,
            probe=lambda _c, _e=None: False,
        )
        self.assertFalse(result['patched'])
        self.assertEqual(result['command'], 'node')
        self.assertEqual(result['reason'], 'runtime-not-found')
        self.assertTrue(result['warning'])

    def test_ignores_permission_error_on_inaccessible_path_entries(self):
        restricted_node = r'C:\Restricted\node.exe'
        ascii_node = r'C:\Program Files\nodejs\node.exe'

        def fake_is_file(self_path):
            if str(self_path).lower() == restricted_node.lower():
                raise PermissionError('Access is denied')
            return str(self_path).lower() == ascii_node.lower()

        with patch.object(Path, 'is_file', fake_is_file):
            result = runtime.resolve_sidecar_runtime(
                platform='win32',
                home=r'C:\Users\张三',
                env={
                    'USERPROFILE': r'C:\Users\张三',
                    'APPDATA': r'C:\Users\张三\AppData\Roaming',
                    'LOCALAPPDATA': r'C:\Users\张三\AppData\Local',
                    'ProgramFiles': r'C:\Program Files',
                    'PATH': r'C:\Restricted;C:\Program Files\nodejs',
                },
                probe=lambda cmd, _e=None: cmd.lower() == ascii_node.lower(),
            )
        self.assertTrue(result['patched'])
        self.assertEqual(result['command'], ascii_node)
        self.assertEqual(result['reason'], 'ascii-node')


class InstallerAndUpdaterSidecarTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='ag-sidecar-rt-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()

    def test_manage_install_adapts_non_ascii_windows_and_preserves_custom_command(self):
        home = self.root / '中文用户'
        local = home / 'AppData' / 'Local'
        plugin = home / '.gemini' / 'config' / 'plugins' / 'antigravity-pulse'
        config = home / '.gemini' / 'config' / 'config.json'
        settings = local / 'AntigravityPulse' / 'settings.json'
        app = local / 'Programs' / 'antigravity' / 'resources' / 'app.asar'
        backups = local / 'AntigravityPulseBackups'
        source_before = (ROOT / 'sidecars' / 'panel' / 'sidecar.json').read_bytes()

        ascii_node = r'C:\Program Files\nodejs\node.exe'
        custom_node = r'D:\CustomNode\node.exe'

        def fake_adapt(sidecar_path, *, existing_config=None, **kwargs):
            return runtime.adapt_sidecar_file(
                sidecar_path,
                existing_config=existing_config,
                platform='win32',
                home=home,
                target=plugin,
                env={'USERPROFILE': str(home), 'APPDATA': str(home / 'AppData' / 'Roaming'),
                     'LOCALAPPDATA': str(local), 'ProgramFiles': r'C:\Program Files', 'PATH': ''},
                exists=lambda p: p.lower() in (ascii_node.lower(), custom_node.lower()),
                probe=lambda cmd, _e=None: cmd.lower() in (ascii_node.lower(), custom_node.lower()),
            )

        fake_sr = type('FakeSR', (), {
            'read_sidecar_config': staticmethod(runtime.read_sidecar_config),
            'adapt_sidecar_file': staticmethod(fake_adapt),
        })()

        with patch.multiple(manager, HOME=home, LOCAL=local, PLUGIN=plugin, CONFIG=config,
                            SETTINGS=settings, APP=app, BACKUPS=backups), \
             patch.object(manager, 'sidecar_runtime', return_value=fake_sr), \
             patch('sys.stdout', io.StringIO()):
            manager.install(panel_only=True)
            installed_cfg = json.loads((plugin / 'sidecars' / 'panel' / 'sidecar.json').read_text(encoding='utf-8'))
            self.assertEqual(installed_cfg['command'], ascii_node)
            self.assertEqual(installed_cfg['args'], ['--max-old-space-size=192', 'main.mjs'])

            # User overrides to a custom valid node.exe; reinstall must carry it forward.
            installed_cfg['command'] = custom_node
            (plugin / 'sidecars' / 'panel' / 'sidecar.json').write_text(json.dumps(installed_cfg), encoding='utf-8')
            manager.install(panel_only=True)
            reinstalled_cfg = json.loads((plugin / 'sidecars' / 'panel' / 'sidecar.json').read_text(encoding='utf-8'))
            self.assertEqual(reinstalled_cfg['command'], custom_node)

        # Repository template must stay untouched.
        self.assertEqual((ROOT / 'sidecars' / 'panel' / 'sidecar.json').read_bytes(), source_before)


if __name__ == '__main__':
    unittest.main()
