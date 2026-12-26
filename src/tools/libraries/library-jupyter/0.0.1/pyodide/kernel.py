# Python in the page (etalii.adp spec 123, FR-042, FR-043, research R5): the kernel that runs a notebook's code in
# Pyodide, in a worker of the page (worker.ts). It says what came of a run as the content of the messages of the
# Jupyter messaging protocol (protocol.ts), each handed to `emit` as JSON: what is printed as a stream, the value of the
# last expression as an execute_result with the MIME bundle its _repr_*_ methods give, what display() shows, the
# figures of matplotlib as image/png, and an error with its traceback. %pip install loads a package the build holds,
# %matplotlib inline is what it always does, and every other magic and shell command is refused in words.
import base64
import io
import json
import os
import sys
import traceback
import types
import warnings

from pyodide.code import eval_code_async

_emit = None
_count = 0
_ns = {"__name__": "__main__", "__builtins__": __builtins__}
_cell_file = "<cell>"

REPRS = (
    ("text/html", "_repr_html_"),
    ("text/markdown", "_repr_markdown_"),
    ("image/svg+xml", "_repr_svg_"),
    ("image/png", "_repr_png_"),
    ("image/jpeg", "_repr_jpeg_"),
    ("text/latex", "_repr_latex_"),
    ("application/json", "_repr_json_"),
)


def _say(content):
    _emit(json.dumps(content, default=str))


def bundle_of(value):
    """The MIME bundle of a value and its metadata, as IPython's formatter makes it."""
    data = {}
    metadata = {}
    whole = getattr(value, "_repr_mimebundle_", None)
    if callable(whole) and not isinstance(value, type):
        try:
            said = whole()
            if isinstance(said, tuple):
                said, metadata = said[0], dict(said[1] or {})
            data.update(said or {})
        except Exception:
            pass
    for mime, name in REPRS:
        if mime in data:
            continue
        method = getattr(value, name, None)
        if not callable(method) or isinstance(value, type):
            continue
        try:
            said = method()
        except Exception:
            continue
        if said is None:
            continue
        if isinstance(said, tuple):
            said, extra = said
            metadata[mime] = extra
        if isinstance(said, bytes):
            said = base64.b64encode(said).decode("ascii")
        data[mime] = said
    data["text/plain"] = repr(value)
    return data, metadata


class Stream(io.TextIOBase):
    """What print writes to, said as a stream message as it is written."""

    def __init__(self, name):
        self.name = name

    def writable(self):
        return True

    def write(self, text):
        if text:
            _say({"type": "stream", "name": self.name, "text": str(text)})
        return len(text)

    def flush(self):
        pass


class DisplayHandle:
    def __init__(self, display_id):
        self.display_id = display_id

    def display(self, value, **kwargs):
        display(value, display_id=self.display_id, **kwargs)

    def update(self, value, **kwargs):
        display(value, display_id=self.display_id, update=True, **kwargs)


_displays = 0


def display(*values, raw=False, display_id=None, update=False, **kwargs):
    """IPython's display(): shows values as outputs of the cell, an update changing what was shown with its id."""
    global _displays
    if display_id is True:
        _displays += 1
        display_id = f"plicea-display-{_displays}"
    for value in values:
        if raw and isinstance(value, dict):
            data, metadata = value, {}
        else:
            data, metadata = bundle_of(value)
        content = {"type": "update_display_data" if update else "display_data", "data": data, "metadata": metadata}
        if display_id:
            content["transient"] = {"display_id": display_id}
        _say(content)
    return DisplayHandle(display_id) if display_id else None


def update_display(value, display_id, **kwargs):
    display(value, display_id=display_id, update=True, **kwargs)


def clear_output(wait=False):
    _say({"type": "clear_output", "wait": bool(wait)})


class _Shown:
    """What IPython.display's HTML, Markdown and the others are: data of one MIME type."""

    mime = "text/plain"

    def __init__(self, data=None, url=None, filename=None, **kwargs):
        if filename is not None:
            with open(filename, "rb" if self.binary else "r") as file:
                data = file.read()
        self.data = data if data is not None else (url or "")

    binary = False

    def _repr_mimebundle_(self, include=None, exclude=None):
        data = self.data
        if isinstance(data, bytes):
            data = base64.b64encode(data).decode("ascii") if self.binary else data.decode("utf-8")
        return {self.mime: data}

    def __repr__(self):
        return f"<IPython.core.display.{type(self).__name__} object>"


def _shown(name, mime, binary=False):
    return type(name, (_Shown,), {"mime": mime, "binary": binary})


HTML = _shown("HTML", "text/html")
Markdown = _shown("Markdown", "text/markdown")
Latex = _shown("Latex", "text/latex")
Math = _shown("Math", "text/latex")
SVG = _shown("SVG", "image/svg+xml")
Javascript = _shown("Javascript", "application/javascript")
JSON = _shown("JSON", "application/json")
Pretty = _shown("Pretty", "text/plain")


class Image(_Shown):
    binary = True

    def __init__(self, data=None, url=None, filename=None, format=None, **kwargs):
        super().__init__(data, url, filename)
        kind = (format or (filename or "").rsplit(".", 1)[-1] or "png").lower()
        self.mime = "image/jpeg" if kind in ("jpg", "jpeg") else "image/png"


def _install_ipython():
    """IPython's display module as notebooks import it: from IPython.display import display, HTML."""
    shown = types.ModuleType("IPython.display")
    for name, value in {
        "display": display,
        "update_display": update_display,
        "clear_output": clear_output,
        "DisplayHandle": DisplayHandle,
        "HTML": HTML,
        "Markdown": Markdown,
        "Latex": Latex,
        "Math": Math,
        "SVG": SVG,
        "Javascript": Javascript,
        "JSON": JSON,
        "Pretty": Pretty,
        "Image": Image,
    }.items():
        setattr(shown, name, value)
    package = types.ModuleType("IPython")
    package.display = shown
    package.get_ipython = lambda: None
    package.version_info = (9, 0, 0)
    package.__version__ = "9.0.0"
    core = types.ModuleType("IPython.core")
    core.display = shown
    sys.modules["IPython"] = package
    sys.modules["IPython.display"] = shown
    sys.modules["IPython.core"] = core
    sys.modules["IPython.core.display"] = shown
    _ns["display"] = display


async def _pip(words):
    import micropip

    names = [word for word in words if not word.startswith("-")]
    if not names:
        raise UsageError("%pip install needs the names of the packages")
    await micropip.install(names)
    print("Installed " + ", ".join(names))


class UsageError(Exception):
    pass


def _magic(line):
    """A line that is a magic or a shell command, as the Python that does it, or a refusal."""
    words = line.split()
    name = words[0].lstrip("%")
    if name == "pip" and len(words) > 1 and words[1] == "install":
        return f"await __plicea_pip({json.dumps(words[2:])})"
    if name == "matplotlib":
        return "pass"
    if line.startswith("!"):
        return f"raise __plicea_usage({json.dumps('Python in the page runs no shell commands: ' + line)})"
    return f"raise __plicea_usage({json.dumps('Python in the page has no magic ' + words[0])})"


def transformed(code):
    """The code with its magics and shell commands made Python."""
    lines = []
    for line in code.split("\n"):
        bare = line.strip()
        indent = line[: len(line) - len(line.lstrip())]
        if bare.startswith("%%"):
            raise UsageError("Python in the page has no cell magic " + bare.split()[0])
        if bare.startswith("%") or bare.startswith("!"):
            lines.append(indent + _magic(bare))
        else:
            lines.append(line)
    return "\n".join(lines)


def _figures():
    """The figures of matplotlib the cell drew, shown as pictures and closed, as the inline backend does."""
    pyplot = sys.modules.get("matplotlib.pyplot")
    if pyplot is None:
        return
    for number in pyplot.get_fignums():
        figure = pyplot.figure(number)
        picture = io.BytesIO()
        with warnings.catch_warnings():
            # Pyodide's build of matplotlib's Agg renderer warns of the floats its own drawing hands it, which
            # matplotlib on a computer does not: no notebook's code causes it, so it is not shown under the cell
            warnings.filterwarnings("ignore", message=r"The [xy] parameter as float was deprecated")
            figure.savefig(picture, format="png", bbox_inches="tight")
        width, height = figure.get_size_inches() * figure.dpi
        _say(
            {
                "type": "display_data",
                "data": {
                    "image/png": base64.b64encode(picture.getvalue()).decode("ascii"),
                    "text/plain": f"<Figure size {width:g}x{height:g} with {len(figure.axes)} Axes>",
                },
                "metadata": {},
            }
        )
    pyplot.close("all")


def _traceback_of(error):
    """The lines of a traceback from the cell's own code on, as Jupyter shows them."""
    lines = traceback.format_exception(type(error), error, error.__traceback__)
    kept = [lines[0]] if lines and lines[0].startswith("Traceback") else []
    own = False
    for line in lines[1:]:
        if _cell_file in line:
            own = True
        if own:
            kept.append(line)
    return [line.rstrip("\n") for line in (kept if own else lines)]


def _last_is_shown(code):
    """Whether the value of the cell's last line is shown: not where it ends in a semicolon, as IPython does."""
    stripped = code.rstrip()
    return not stripped.endswith(";")


async def run(code, emit):
    """Runs a cell's code; answers JSON of its status and execution count."""
    global _emit, _count, _cell_file
    _emit = emit
    _count += 1
    count = _count
    _cell_file = f"<cell {count}>"
    status = "ok"
    out, err = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = Stream("stdout"), Stream("stderr")
    try:
        python = transformed(code)
        value = await eval_code_async(
            python,
            globals=_ns,
            filename=_cell_file,
            return_mode="last_expr" if _last_is_shown(python) else "none",
        )
        _figures()
        if value is not None:
            _ns["_"] = value
            data, metadata = bundle_of(value)
            _say({"type": "execute_result", "data": data, "metadata": metadata, "count": count})
    except KeyboardInterrupt:
        status = "aborted"
        _say({"type": "error", "ename": "KeyboardInterrupt", "evalue": "", "traceback": ["KeyboardInterrupt"]})
    except BaseException as error:
        status = "error"
        try:
            _figures()
        except Exception:
            pass
        _say(
            {
                "type": "error",
                "ename": type(error).__name__,
                "evalue": str(error),
                "traceback": _traceback_of(error),
            }
        )
    finally:
        sys.stdout.flush()
        sys.stdout, sys.stderr = out, err
    return json.dumps({"status": status, "count": count})


# matplotlib's backend in the page, as matplotlib-inline is Jupyter's: it draws with Agg, and plt.show() shows the
# figures drawn so far as pictures under the cell
INLINE = """
from matplotlib.backends.backend_agg import FigureCanvasAgg as FigureCanvas
from matplotlib.backend_bases import FigureManagerBase as FigureManager
import sys


def show(*args, **kwargs):
    sys.modules["plicea_kernel"].figures()
"""


def start(folder):
    """Readies the kernel: matplotlib draws as Jupyter's inline backend does, the cells run in the notebook's folder,
    and IPython's display module and the magics are there."""
    backends = "/home/pyodide/.plicea"
    os.makedirs(backends, exist_ok=True)
    with open(f"{backends}/plicea_inline.py", "w") as file:
        file.write(INLINE)
    sys.path.append(backends)
    sys.modules["plicea_kernel"] = types.SimpleNamespace(figures=_figures)
    os.environ["MPLBACKEND"] = "module://plicea_inline"
    os.makedirs(folder, exist_ok=True)
    os.chdir(folder)
    if folder not in sys.path:
        sys.path.insert(0, folder)
    _install_ipython()
    _ns["__plicea_pip"] = _pip
    _ns["__plicea_usage"] = UsageError
