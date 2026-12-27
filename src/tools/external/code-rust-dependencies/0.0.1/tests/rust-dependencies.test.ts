/* The Rust Dependencies tool: what its reader finds in programs that make their structs by hand, in one crate and in a
   workspace. Nothing is built. */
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

const taken = ({ types }: Analysis): string[] =>
  types.flatMap(one =>
    (one.takes ?? []).map(take => `${one.name}: ${take.name} ${take.type} ${JSON.stringify(take.when)}`),
  );

async function read(sources: Record<string, string>): Promise<Analysis> {
  const folder = await tempFolder('rust-dependencies');
  try {
    await write(folder, sources);
    return analysisOf(await readSource(host, { root: folder, file: folder }));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
const bare = (name = ''): string => name.split('::').slice(-1).join();
const said = ({ registrations }: Analysis): string[] =>
  registrations
    .map(
      ({ service, type, life, when }) =>
        `${bare(service)}: ${bare(type)} ${life}${(when ?? []).map(one => ` [${'values' in one ? one.values.join() : 'any'}]`).join('')}`,
    )
    .sort();
const switches = (found: Analysis): Array<[string, string[]]> =>
  found.switches.map(one => [one.label, one.values.map(value => value.label)]);
const packageOf = (name: string): string => `[package]\nname = "${name}"\nversion = "0.1.0"\nedition = "2021"\n`;

const SERVICE = `use std::sync::Arc;

pub trait OrderStore: Send + Sync {
    fn all(&self) -> Vec<Order>;
}
pub trait Mailer {
    fn send(&self, to: &str);
}
pub trait Clock {
    fn now(&self) -> u64;
}
pub struct Order {
    pub id: u32,
}
pub struct OrderService<C: Clock> {
    store: Arc<dyn OrderStore>,
    mailer: Box<dyn Mailer + Send + Sync>,
    clock: C,
}
impl<C> OrderService<C>
where
    C: Clock,
{
    pub fn new(store: Arc<dyn OrderStore>, mailer: Box<dyn Mailer + Send + Sync>, clock: C) -> Self {
        Self { store, mailer, clock }
    }
}
`;

test('trait objects, generic parameters and what the command line chooses are followed', async () => {
  const found = await read({
    'Cargo.toml': packageOf('orders'),
    'src/service.rs': SERVICE,
    'src/adapters/mod.rs': 'pub mod memory;\npub mod sql;\n',
    'src/adapters/memory.rs': `use crate::service::{Order, OrderStore};
#[derive(Default)]
pub struct MemoryStore {
    orders: Vec<Order>,
}
impl OrderStore for MemoryStore {
    fn all(&self) -> Vec<Order> { vec![] }
}
`,
    'src/adapters/sql.rs': `use crate::service::{Order, OrderStore};
use std::sync::Arc;
pub struct Pool { url: String }
impl Pool {
    pub async fn connect(url: &str) -> anyhow::Result<Self> { Ok(Self { url: url.to_owned() }) }
    pub fn run(&self) {}
}
pub struct SqlStore { pool: Arc<Pool> }
impl SqlStore {
    pub fn new(pool: Arc<Pool>) -> Self { Self { pool } }
}
impl OrderStore for SqlStore {
    fn all(&self) -> Vec<Order> { self.pool.run(); vec![] }
}
`,
    'src/main.rs': `mod adapters;
mod service;
use adapters::{memory::MemoryStore, sql::{Pool, SqlStore}};
use clap::Parser;
use service::{Clock, Mailer, OrderService, OrderStore};
use std::sync::Arc;

#[derive(Parser)]
struct Args {
    #[arg(long)]
    dry_run: bool,
    #[arg(long, default_value = "memory")]
    store: String,
}
struct SystemClock;
impl Clock for SystemClock { fn now(&self) -> u64 { 0 } }
struct Smtp { host: String }
impl Mailer for Smtp { fn send(&self, _to: &str) {} }
struct NoMail;
impl Mailer for NoMail { fn send(&self, _to: &str) {} }

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let args = Args::parse();
    let store: Arc<dyn OrderStore> = if args.store == "sql" {
        let pool = Arc::new(Pool::connect("db").await?);
        Arc::new(SqlStore::new(pool.clone()))
    } else {
        Arc::new(MemoryStore::default())
    };
    let mailer: Box<dyn Mailer + Send + Sync> = if args.dry_run {
        Box::new(NoMail)
    } else {
        Box::new(Smtp { host: std::env::var("SMTP").unwrap_or_else(|_| "localhost".to_string()) })
    };
    let orders = Arc::new(OrderService::new(Arc::clone(&store), mailer, SystemClock));
    println!("{}", orders.clock.now());
    Ok(())
}
`,
  });
  assert.deepEqual(switches(found), [
    ['Store', ['sql', 'Other']],
    ['Dry run', ['Yes', 'No']],
  ]);
  assert.deepEqual(said(found), [
    'Clock: SystemClock singleton',
    'Mailer: NoMail singleton [Yes]',
    'Mailer: Smtp singleton [No]',
    'OrderService: OrderService singleton',
    'OrderStore: MemoryStore singleton [Other]',
    'OrderStore: SqlStore singleton [sql]',
    'Pool: Pool singleton [sql]',
  ]);
});

test('a program is followed into the crates of its workspace, and a choice behind one that fails is found', async () => {
  const found = await read({
    'Cargo.toml': '[workspace]\nmembers = ["crates/*"]\n',
    'crates/shop-core/Cargo.toml': packageOf('shop-core'),
    'crates/shop-core/src/lib.rs': `pub mod prices;
pub use prices::{ByWeight, Fixed, Pricing};
`,
    'crates/shop-core/src/prices.rs': `pub type Cents = u64;
pub trait Pricing { fn price(&self) -> Cents; }
pub struct Fixed { pub cents: Cents }
impl Pricing for Fixed { fn price(&self) -> Cents { self.cents } }
pub struct ByWeight { rate: Cents }
impl ByWeight { pub fn new(rate: Cents) -> Self { Self { rate } } }
impl Pricing for ByWeight { fn price(&self) -> Cents { self.rate } }
`,
    'crates/shop/Cargo.toml': `${packageOf('shop')}[dependencies]\nshop-core = { path = "../shop-core" }\n`,
    'crates/shop/src/main.rs': `use shop_core::{ByWeight, Fixed, Pricing};
use std::env;
struct Audit;
impl Audit { fn new() -> Self { Audit } fn note(&self) {} }
struct Shop { pricing: Box<dyn Pricing>, audit: Option<Audit> }
impl Shop {
    fn new(pricing: Box<dyn Pricing>, audit: Option<Audit>) -> Self { Self { pricing, audit } }
}
fn pricing() -> Result<Box<dyn Pricing>, String> {
    match env::var("PRICING").as_deref() {
        Ok("fixed") => Ok(Box::new(Fixed { cents: 100 })),
        Ok("weight") => Ok(Box::new(ByWeight::new(5))),
        _ => Err("PRICING is fixed or weight.".into()),
    }
}
fn main() -> Result<(), String> {
    let audit = if env::var("AUDIT").is_ok() { Some(Audit::new()) } else { None };
    let shop = Shop::new(pricing()?, audit);
    println!("{}", shop.pricing.price());
    Ok(())
}
`,
  });
  assert.deepEqual(said(found), [
    'Audit: Audit singleton [Yes]',
    'Pricing: ByWeight singleton [weight]',
    'Pricing: Fixed singleton [fixed]',
    'Shop: Shop singleton',
  ]);
});

test('what a crate only offers, and a source that cannot be read, give no diagram of something else', async () => {
  const library = await read({ 'Cargo.toml': packageOf('orders'), 'src/lib.rs': SERVICE });
  assert.deepEqual(library.registrations, []);
  const broken = await read({ 'Cargo.toml': packageOf('orders'), 'src/main.rs': 'fn main() { let a = ' });
  assert.deepEqual(broken.registrations, []);
});

test('the file the Smart Meter Hub of the Atlas Platform keeps is what its source says', async () => {
  const folder = resolve('examples/smart-meter-hub');
  const kept = readDependencies(await readFile(join(folder, '.dependencies.adp'), 'utf8')).document;
  const found = analysisOf(await readSource(host, { root: folder, file: folder }));
  assert.deepEqual(said(kept), said(found));
  assert.deepEqual(taken(kept), taken(found));
  assert.deepEqual(switches(kept), [
    ['Readings', ['None', 'Other']],
    ['Tariff', ['day-night', 'None', 'flat']],
  ]);
});
