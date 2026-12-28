/* What is read of a Rust file for the canvas of a Rust project (model/source.ts): its module, its types and its public
   functions, with the traits they implement and the members others reach, from text no compiler has seen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moduleName, typesInSource } from '../format/source';
import { nth } from '../../../../../core/platform/present';

const only = (text: string, name: string) => {
  const found = typesInSource(text, 'src/reading.rs').find(one => one.fullName === name);
  assert.ok(found, name);
  return found;
};

test('the structs, enums, unions, traits, types and public functions of a file are read', () => {
  const text = `
/// pub struct Said;
pub struct Unit;
#[derive(Debug, Clone)]
pub struct Pair(pub u8, String);
pub(crate) enum Quality { Good, Estimated { by: u8 }, Missing(String), #[default] Other = 4 }
union Bits { pub a: u32, b: f32 }
pub type Watts = u64;
pub const LIMIT: u32 = 4;
pub fn parse(text: &str, mut limit: usize) -> Result<Vec<u8>, String> { let a = "}"; todo!() }
fn hidden() {}
pub mod inner { pub struct Deep; pub trait Way { fn go(&self); } }
#[cfg(test)]
mod tests { struct Fake; }
macro_rules! make { () => { struct Made; } }
`;
  assert.deepEqual(
    typesInSource(text, 'src/reading.rs').map(one => `${one.form} ${one.fullName}`),
    [
      'module ./reading',
      'struct Unit',
      'struct Pair',
      'enum Quality',
      'union Bits',
      'type Watts',
      'function parse',
      'struct inner::Deep',
      'trait inner::Way',
    ],
  );
  assert.deepEqual(only(text, './reading').members, ['Unit', 'Pair', 'Quality', 'Watts', 'LIMIT', 'parse()', 'inner']);
  assert.deepEqual(only(text, 'Quality').members, ['Good', 'Estimated', 'Missing', 'Other']);
  assert.deepEqual(only(text, 'Quality').modifiers, ['pub(crate)']);
  assert.deepEqual(only(text, 'Pair').bases, ['Debug', 'Clone']);
  assert.deepEqual(only(text, 'Bits').members, ['a']);
  assert.deepEqual(only(text, 'Watts').bases, ['u64']);
  assert.deepEqual(only(text, 'parse').members, ['text', 'limit']);
  assert.equal(only(text, 'inner::Deep').namespace, 'inner');
  assert.equal(only(text, 'Unit').line, 3);
});

test('what an impl block says is of its type: its public functions, and the traits it implements before those it derives', () => {
  const text = `
#[derive(Debug)]
pub struct Hub<'a, T: Fn(u8) -> u8> where T: Clone { pub name: &'a str, pub(crate) meters: Vec<T>, own: u8 }
impl<'a, T: Fn(u8) -> u8> Hub<'a, T> where T: Clone {
    pub const LIMIT: usize = 8;
    pub fn new(name: &'a str) -> Self { Self { name } }
    pub async fn read(&self) {}
    fn secret(&self) {}
}
impl<T> std::fmt::Display for Hub<'_, T> { fn fmt(&self) {} }
impl From<u8> for Elsewhere { fn from(a: u8) -> Self { a } }
`;
  const hub = only(text, 'Hub');
  assert.equal(hub.name, "Hub<'a, T: Fn(u8) -> u8>");
  assert.deepEqual(hub.members, ['name', 'meters', 'LIMIT', 'new()', 'read()']);
  assert.deepEqual(hub.bases, ['std::fmt::Display', 'Debug']);
});

test('a trait has the traits it asks for and all its functions', () => {
  const tariff = only(
    `pub trait Tariff: Send + Sync + 'static where Self: Sized { type Rate; const A: u8; fn price(&self) -> u8; fn name(&self) -> String { String::new() } }`,
    'Tariff',
  );
  assert.deepEqual(tariff.bases, ['Send', 'Sync']);
  assert.deepEqual(tariff.members, ['Rate', 'A', 'price()', 'name()']);
});

test('a module has what it makes public, and the modules it is made of', () => {
  const text = `
//! The crate.
pub mod reading;
mod usage;
use crate::tariff::Tariff;
pub use reading::{Reading, parse as parse_all};
pub use usage::*;
pub fn run() {}
`;
  const module = nth(typesInSource(text, 'src/lib.rs'), 0);
  assert.equal(module.fullName, './lib');
  assert.deepEqual(module.members, ['reading', 'Reading', 'parse_all', '* of usage', 'run()']);
  assert.deepEqual(module.bases, ['reading', 'usage', 'tariff']);
  assert.equal(moduleName('src/alarms/mod.rs'), 'alarms');
});
