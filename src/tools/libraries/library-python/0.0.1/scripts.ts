/* What Python itself is asked to do for the Python tools, each a small program of its standard library that python runs
   with -c, so that nothing has to be written on the computer first: whether modules are there, compiling every file of a
   folder, and running tests with pytest while each result is kept. Each tells what it found as one line of JSON after
   MARK, at its end (results.ts, toldIn). */

/** What stands before the line of JSON a script tells. */
export const MARK = '@plicea-python@';

/** The folders that hold no code of a project: what is installed and built, and what git and the IDEs keep. Those whose
    name starts with a dot are left out as well. */
export const LEFT_OUT = ['__pycache__', 'node_modules', 'site-packages', 'build', 'dist', 'venv', 'env'] as const;

/** Ends with 0 where every module it is given by its name can be imported, else with 3. */
export const HAS = `
import importlib.util, sys
sys.exit(0 if all(importlib.util.find_spec(name) for name in sys.argv[1:]) else 3)
`;

/** Compiles every Python file under the folder it runs in, writing nothing, and tells the errors and the warnings of the
    compiler. */
export const COMPILE = `
import json, os, sys, tokenize, warnings
left_out = set(${JSON.stringify(LEFT_OUT)})
found, count = [], 0
def tell(severity, code, message, file, line, column):
    found.append(dict(severity=severity, code=code, message=str(message), file=file, line=line or 1, column=column or 1))
for folder, folders, files in os.walk('.'):
    folders[:] = sorted(one for one in folders if one not in left_out and not one.startswith('.')
                        and not os.path.exists(os.path.join(folder, one, 'pyvenv.cfg')))
    for name in sorted(files):
        if not name.endswith(('.py', '.pyw')):
            continue
        path = os.path.normpath(os.path.join(folder, name)).replace(os.sep, '/')
        count += 1
        with warnings.catch_warnings(record=True) as said:
            warnings.simplefilter('always')
            try:
                with tokenize.open(path) as file:
                    text = file.read()
                compile(text, path, 'exec', dont_inherit=True)
            except SyntaxError as error:
                tell('error', type(error).__name__, error.msg, path, error.lineno, error.offset)
            except (ValueError, OSError) as error:
                tell('error', type(error).__name__, error, path, 1, 1)
        for one in said:
            tell('warning', one.category.__name__, one.message, path, one.lineno, 1)
print('\\n' + ${JSON.stringify(MARK)} + json.dumps(dict(files=count, diagnostics=found)))
sys.exit(1 if any(one['severity'] == 'error' for one in found) else 0)
`;

/** Runs pytest with the arguments it is given, and tells what each test came to. */
export const TEST = `
import json, os, sys
import pytest
class Told:
    def __init__(self):
        self.results, self.errors = {}, []
    def pytest_runtest_logreport(self, report):
        one = self.results.setdefault(report.nodeid, dict(
            id=report.nodeid, outcome='passed', ms=0, message='', stack='', file='', line=0, output=''))
        one['ms'] += round(report.duration * 1000)
        if report.when == 'teardown' or report.failed:
            one['output'] = '\\n'.join(text for _, text in report.sections if text)[-20000:]
        crash = getattr(report.longrepr, 'reprcrash', None)
        if report.failed:
            one['outcome'] = 'failed'
            one['message'] = one['message'] or (crash.message if crash else str(report.longrepr)[-4000:])
            one['stack'] = one['stack'] or report.longreprtext[-20000:]
            if crash and not one['file']:
                one['file'], one['line'] = os.path.abspath(crash.path), crash.lineno
        elif report.skipped and one['outcome'] == 'passed':
            one['outcome'] = 'skipped'
            why = getattr(report, 'wasxfail', None)
            if why is not None:
                one['message'] = 'Expected to fail' + (': ' + why.removeprefix('reason: ') if why else '')
            elif isinstance(report.longrepr, tuple):
                one['message'] = str(report.longrepr[2]).removeprefix('Skipped: ')
    def pytest_collectreport(self, report):
        if report.failed:
            crash = getattr(report.longrepr, 'reprcrash', None)
            path = str(getattr(report, 'fspath', '') or report.nodeid)
            self.errors.append(dict(
                file=os.path.abspath(crash.path) if crash else os.path.abspath(path),
                line=crash.lineno if crash else 1,
                message=(crash.message if crash else report.longreprtext)[-4000:]))
told = Told()
code = int(pytest.main(sys.argv[1:], plugins=[told]))
sys.stdout.flush()
print('\\n' + ${JSON.stringify(MARK)} + json.dumps(dict(results=list(told.results.values()), errors=told.errors)), flush=True)
sys.exit(code)
`;
