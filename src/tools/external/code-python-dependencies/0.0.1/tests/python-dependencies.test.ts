/* The Python Dependencies tool: what its reader finds in programs that make their classes by hand, and in those of FastAPI,
   dependency-injector and injector. The Python of the computer reads the source; nothing of the packages is installed or
   run. */
import assert from 'node:assert/strict';
import { readFile, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { tempFolder, write } from '../../../../../../test/support/for-tools';
import type { ToolIo } from '../../../../../core/platform/kind';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { files } from '../../../../ide/ide-io/0.0.1/service/public';
import { processesOf } from '../../../../ide/ide-io/0.0.1/service/processes-of';
import { type Analysis, analysisOf, readDependencies } from '../../../../libraries/library-dependencies/0.0.1/public';
import { readSource } from '../service/reader';
import { standIn } from '../../../../../../test/support/stand-in';

const host = standIn<ToolServiceHost>({
  io: (tool: { io: ToolIo }) => ({ home: homedir(), files, ...processesOf(tool) }),
  offered: { processes: true },
  settingOf: () => Promise.resolve(undefined),
});
const PROJECT = `[project]
name = "shop"
version = "0.1.0"
`;

const taken = ({ types }: Analysis): string[] =>
  types.flatMap(one =>
    (one.takes ?? []).map(take => `${one.name}: ${take.name} ${take.type} ${JSON.stringify(take.when)}`),
  );

async function read(sources: Record<string, string>): Promise<Analysis> {
  const folder = await tempFolder('python-dependencies');
  try {
    await write(folder, { 'pyproject.toml': PROJECT, 'src/shop/__init__.py': '', ...sources });
    return analysisOf(await readSource(host, { root: folder, file: folder }));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
const bare = (name = ''): string => name.split('.').slice(-1).join();
const said = ({ registrations }: Analysis): string[] =>
  registrations
    .map(
      ({ service, type, life, when }) =>
        `${bare(service)}: ${bare(type)} ${life}${(when ?? []).map(one => ` [${'values' in one ? one.values.join() : 'any'}]`).join('')}`,
    )
    .sort();

const SERVICES = `from abc import ABC, abstractmethod
class OrderStore(ABC):
    @abstractmethod
    def save(self, order: str) -> None: ...
class FileStore(OrderStore):
    def __init__(self, path: str) -> None:
        self.path = path
    def save(self, order: str) -> None:
        pass
class MemoryStore(OrderStore):
    def save(self, order: str) -> None:
        pass
class Mailer:
    def __init__(self, host: str) -> None:
        self.host = host
class Checkout:
    def __init__(self, store: OrderStore, mailer: Mailer) -> None:
        self.store = store
        self.mailer = mailer
`;

test('a program that makes its classes itself is read, with the settings it chooses by', async () => {
  const found = await read({
    'src/shop/services.py': SERVICES,
    'src/shop/data.py': `from dataclasses import dataclass
from datetime import date
@dataclass(frozen=True)
class Period:
    first: date
    last: date
    def days(self) -> int:
        return (self.last - self.first).days
@dataclass
class Bill:
    period: Period
`,
    'src/shop/main.py': `import os
from datetime import date
from shop.data import Bill, Period
from shop.services import Checkout, FileStore, Mailer, MemoryStore, OrderStore
def store_of(kind: str) -> OrderStore:
    match kind:
        case "file":
            return FileStore("orders")
        case "memory":
            return MemoryStore()
        case _:
            raise ValueError(kind)
def main() -> None:
    checkout = Checkout(store_of(os.environ["SHOP_STORE"]), Mailer("localhost"))
    checkout.store.save(str(Bill(Period(date.today(), date.today()))))
if __name__ == "__main__":
    main()
`,
  });
  assert.deepEqual(
    found.switches.map(one => [one.label, one.values.map(value => value.label)]),
    [['Shop store', ['file', 'memory']]],
  );
  /* what only holds values is no part of it */
  assert.deepEqual(said(found), [
    'Checkout: Checkout singleton',
    'Mailer: Mailer singleton',
    'OrderStore: FileStore singleton [file]',
    'OrderStore: MemoryStore singleton [memory]',
  ]);
});

test('the providers of dependency-injector are followed', async () => {
  const found = await read({
    'src/shop/services.py': SERVICES,
    'src/shop/containers.py': `from dependency_injector import containers, providers
from . import services
class Container(containers.DeclarativeContainer):
    config = providers.Configuration()
    store = providers.Selector(
        config.store.kind,
        file=providers.Singleton(services.FileStore, path=config.store.path),
        memory=providers.Singleton(services.MemoryStore),
    )
    mailer = providers.Singleton(services.Mailer, host=config.mail.host)
    checkout = providers.Factory(services.Checkout, store=store, mailer=mailer)
`,
    'src/shop/main.py': `from dependency_injector.wiring import Provide, inject
from shop.containers import Container
from shop.services import Checkout
@inject
def main(checkout: Checkout = Provide[Container.checkout]) -> None:
    checkout.store.save("1")
if __name__ == "__main__":
    container = Container()
    container.config.from_yaml("config.yml")
    container.wire(modules=[__name__])
    main()
`,
  });
  assert.deepEqual(said(found), [
    'Checkout: Checkout transient [file]',
    'Checkout: Checkout transient [memory]',
    'Mailer: Mailer singleton',
    'OrderStore: FileStore singleton [file]',
    'OrderStore: MemoryStore singleton [memory]',
  ]);
});

test('the modules of injector are followed', async () => {
  const found = await read({
    'src/shop/services.py': SERVICES,
    'src/shop/__main__.py': `import os
from injector import Binder, Injector, Module, provider, singleton
from shop.services import FileStore, Mailer, MemoryStore, OrderStore, Checkout
class Stores(Module):
    def configure(self, binder: Binder) -> None:
        if os.environ.get("SHOP_STORE") == "file":
            binder.bind(OrderStore, to=FileStore("orders"), scope=singleton)
        else:
            binder.bind(OrderStore, to=MemoryStore, scope=singleton)
    @singleton
    @provider
    def mailer(self) -> Mailer:
        return Mailer(os.environ["SMTP_HOST"])
def main() -> None:
    injector = Injector([Stores()])
    checkout = injector.get(Checkout)
    print(checkout)
main()
`,
  });
  assert.deepEqual(said(found), [
    'Checkout: Checkout transient',
    'Mailer: Mailer singleton',
    'OrderStore: FileStore singleton [file]',
    'OrderStore: MemoryStore singleton [Other]',
  ]);
});

test('the dependencies of FastAPI are followed, with the settings pydantic reads', async () => {
  const found = await read({
    'src/shop/services.py': SERVICES,
    'src/shop/app.py': `from collections.abc import Iterator
from functools import lru_cache
from typing import Annotated
from fastapi import APIRouter, Depends, FastAPI
from pydantic_settings import BaseSettings
from .services import Checkout, FileStore, Mailer, MemoryStore, OrderStore
class Settings(BaseSettings):
    store: str = "file"
    host: str = "localhost"
@lru_cache
def get_settings() -> Settings:
    return Settings()
def get_store(settings: Annotated[Settings, Depends(get_settings)]) -> Iterator[OrderStore]:
    if settings.store == "file":
        yield FileStore("orders")
    else:
        yield MemoryStore()
mailer = Mailer("localhost")
def get_mailer() -> Mailer:
    return mailer
StoreDep = Annotated[OrderStore, Depends(get_store)]
def get_checkout(store: StoreDep, mailer: Mailer = Depends(get_mailer)) -> Checkout:
    return Checkout(store, mailer)
app = FastAPI()
router = APIRouter()
@app.post("/orders")
def order(checkout: Annotated[Checkout, Depends(get_checkout)]) -> str:
    return "ok"
@router.get("/orders")
async def orders(store: StoreDep) -> list[str]:
    return []
app.include_router(router)
`,
  });
  assert.deepEqual(said(found), [
    'Checkout: Checkout scoped',
    'Mailer: Mailer singleton',
    'OrderStore: FileStore scoped [file]',
    'OrderStore: MemoryStore scoped [Other]',
  ]);
  assert.deepEqual(
    found.types.find(one => one.form === 'program')?.takes?.map(one => bare(one.type)),
    ['Checkout', 'OrderStore'],
  );
});

test('the file the Reading collector of the Atlas Platform keeps is what its source says', async () => {
  const folder = resolve('examples/reading-collector');
  const kept = readDependencies(await readFile(join(folder, '.dependencies.adp'), 'utf8')).document;
  const found = analysisOf(await readSource(host, { root: folder, file: folder }));
  assert.deepEqual(said(kept), said(found));
  assert.deepEqual(taken(kept), taken(found));
  assert.deepEqual(
    kept.switches.map(one => [one.label, one.values.map(value => value.label)]),
    [['Command', ['demo', 'collect', 'watch', 'status', 'head-end']]],
  );
});
