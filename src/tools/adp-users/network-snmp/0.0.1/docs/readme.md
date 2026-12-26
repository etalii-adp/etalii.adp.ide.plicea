# SNMP Devices

SNMP Devices shows what switches, routers, printers, power supplies and servers say of themselves over SNMP, and changes their configuration with undo and redo.

![A switch with 24 interfaces, a lamp for each, and what one of them receives and sends as two lines](network-snmp.png)

## See how a device is

- Add a device by its address. SNMP versions 1, 2c and 3 are spoken, the last with authentication and encryption.
- Overview says what the device is, how long it has run and which of its interfaces are up. What you watch shows there as a value, a bar, a line over time or how fast it rises.
- Interfaces lays the device out as its front, with a lamp for each interface, and lists for each one its speed, what it receives and sends, and its errors.
- Browse holds every object by its name in the tree they are numbered in. Search it, read a group or a whole table, and watch or set an object from there. Import the MIB file of a device's maker to see its own objects by name too.
- Keep These Values stores what a device answered in the document, so that others see it where the device cannot be reached.

![The overview of a switch: what it is, its interfaces, and what is watched of it](network-snmp-overview.png)

## Change its configuration

What a device should be set to is written down first and applied after that.

1. Change a name, a contact, an interface or any other object that can be set. The device is not changed yet: the setting stands under Configuration, beside what the device has now. Undo and Redo take it back and make it again, as every change in Plicea.
2. Press Apply. The first time you are asked whether this device may be changed at all. Each time you see what will change, from what to what, before it is done.
3. Each object is read again after it is set, so that you know the device took it. One it refuses is in the Problems, with why.
4. History lists what you changed with what was there before. Undo there puts the old value back on the device, and Redo sets the new one again. A value that something else changed since is left alone.

If you undo a setting that was applied already, the configuration says that the device still has it. Apply puts back what was there before, or choose Leave It.

![The configuration of a switch: a name that differs from what the device has, and Apply](network-snmp-configuration.png)

## Together, and with the agent

- The agent reads and walks devices, finds objects, writes settings and compares them with the devices. It applies them only to a device you allowed changes on, and can undo and redo what was applied.
- With Collaborate others see the same devices and write settings with you. Your passwords and communities stay yours, and only you apply.
- A device that does not answer, a setting that differs and a password that stands in the file are listed in the Problems.

## Passwords

A community or a password you set as a secret stays in your own Plicea and is never in the document. It is used only for the address you set it for: when the address of a device changes, you are asked to set it again. SNMP versions 1 and 2c send the community unencrypted, so use version 3 where others can listen in.

## Where it reaches

Plicea on your own computer or server asks the devices, at any address it reaches. A browser cannot send SNMP, so the online version shows the values the document keeps, and lets you write settings to apply later. It asks the device that shows, one at a time; it does not search the network for devices, and it does not receive traps.

The Atlas Platform example has a device to try it on, under Quality, Service checks: the public test service of LeXtudio at demo.pysnmp.com. Anybody reads and changes it, so what it says varies.

## How it is kept

One `.adp` file in YAML, with a line for each device, each setting and each object that is watched, so that two people who add one do not get in each other's way in Git.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
