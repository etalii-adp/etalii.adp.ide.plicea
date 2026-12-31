/* The types of C# source, read from its text (model/source.ts): every form of type, nested and generic ones, the bases,
   the members, and what is no type though it reads like one. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joinedTypes, typesInSource } from '../format/source';
import { leading } from '../../../../../core/platform/present';

const said = (text: string) => typesInSource(text).map(one => `${one.form} ${one.fullName}`);

test('every form of type is found, with its namespace and the line of its name', () => {
  const types = typesInSource(`using System;

namespace Atlas.Grid.Switching;

/// <summary>A class in a comment is none: class Nothing { }</summary>
public sealed class Breaker(string id, double rating = 4) : ISwitch, IEquatable<Breaker>
{
    private const string Text = "class Hidden { }";
    private int _operations, _trips;
    public (int From, int To) Range { get; }
    public List<(int, int)> Ranges() { return []; }
    public string Id { get; } = id;
    public SwitchState State { get; private set; } = SwitchState.Open;
    public bool IsClosed => State == SwitchState.Closed;
    public event EventHandler? Tripped;

    public Breaker() : this("none") { }

    [Obsolete("use Close")]
    public void Shut() => Close();
    public async Task<IReadOnlyList<int>> CloseAsync<T>(Func<T, bool> when) where T : class
    {
        if (when(default!)) { return []; }
        return [1];
    }
    bool IEquatable<Breaker>.Equals(Breaker? other) => other is { Id: var one } && one == Id;
}

public interface ISwitch { void Close(); string Id { get; } }
internal enum SwitchState { Open, [Obsolete] Closed = 4, Tripped }
public readonly record struct Reading(double Volts, double Amperes);
public abstract record Event(DateTimeOffset At) { public string Kind => GetType().Name; }
public struct Span { public int From; public int To; }
public delegate bool Trips(Reading reading, double limit);
`);
  assert.deepEqual(
    types.map(one => [one.form, one.fullName, one.line]),
    [
      ['class', 'Atlas.Grid.Switching.Breaker', 6],
      ['interface', 'Atlas.Grid.Switching.ISwitch', 29],
      ['enum', 'Atlas.Grid.Switching.SwitchState', 30],
      ['record', 'Atlas.Grid.Switching.Reading', 31],
      ['record', 'Atlas.Grid.Switching.Event', 32],
      ['struct', 'Atlas.Grid.Switching.Span', 33],
      ['delegate', 'Atlas.Grid.Switching.Trips', 34],
    ],
  );
  const [breaker, switches, state, reading, event, span] = leading(types, 6);
  assert.deepEqual(breaker.bases, ['ISwitch', 'IEquatable<Breaker>']);
  assert.deepEqual(breaker.modifiers, ['sealed']);
  assert.deepEqual(breaker.members, [
    'Range',
    'Ranges()',
    'Id',
    'State',
    'IsClosed',
    'Tripped',
    'Shut()',
    'CloseAsync()',
  ]);
  /* those of an interface are for everyone */
  assert.deepEqual(switches.members, ['Close()', 'Id']);
  assert.deepEqual(state.members, ['Open', 'Closed', 'Tripped']);
  assert.deepEqual(reading.members, ['Volts', 'Amperes']);
  assert.deepEqual(event.members, ['At', 'Kind']);
  assert.deepEqual(span.members, ['From', 'To']);
});

test('nested and generic types are told apart, in namespaces with a body too', () => {
  assert.deepEqual(
    said(`namespace A { namespace B { class Box { enum Size { S } } class Box<T> : Box where T : struct { } } class C; }
namespace D.E { partial interface IOne<in TKey, out TValue> { } }`),
    ['class A.B.Box', 'enum A.B.Box.Size', 'class A.B.Box`1', 'class A.C', 'interface D.E.IOne`2'],
  );
});

test('what only reads like a type is none', () => {
  assert.deepEqual(
    said(`class Real<T> where T : class, new() {
  void Go() { var text = """
class Raw { }
"""; Action a = delegate { }; var record = 1; record = 2; var c = 'x'; }
}`),
    ['class Real`1'],
  );
  assert.deepEqual(said(''), []);
  assert.deepEqual(said('class'), []);
  /* a file that is being typed in is read as far as it goes */
  assert.deepEqual(said('namespace X; class Half { void A() {'), ['class X.Half']);
});

test('the parts of a partial type are one', () => {
  const [one, ...others] = leading(
    joinedTypes([
      ...typesInSource('partial class Window : Base { public void A() { } }'),
      ...typesInSource('sealed partial class Window : IDisposable { internal int B; }'),
    ]),
    1,
  );
  assert.equal(others.length, 0);
  assert.deepEqual(one.bases, ['Base', 'IDisposable']);
  assert.deepEqual(one.members, ['A()', 'B']);
  assert.deepEqual(one.modifiers, ['partial', 'sealed']);
});
