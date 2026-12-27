/* The objects the tool knows without a MIB file: what nearly every device answers, from the standard modules (SNMPv2-MIB,
   IF-MIB, IP-MIB, TCP-MIB, UDP-MIB, HOST-RESOURCES-MIB, ENTITY-MIB, UPS-MIB, BRIDGE-MIB) and from Net-SNMP's own. The
   names, numbers, types and the names of their values are those of the modules; what they are for is said in words of
   our own. A line is one object: its name, its number after that of an object above it, what its value is, whether it
   can be read (r), written (w) or neither (-), what it is for, and after that, where there are any, the names of its
   values, what the rows of its table are known by, and its unit. Any other object comes from a MIB file (mib-read.ts). */
import type { Access, MibObject } from '../document';
import { ROW_STATUS } from './values';
import { leading, present } from '../../../../../core/platform/present';

const LINES = String.raw`
mgmt|1.3.6.1.2||-|What the internet's own modules define
mib-2|mgmt.1||-|The standard objects of a device
enterprises|1.3.6.1.4.1||-|The objects of the makers of devices, each under a number of its own
transmission|mib-2.10||-|What is of one kind of line
#SNMPv2-MIB
system|mib-2.1||-|Who and what the device is
sysDescr|system.1|text|r|What the device is: its hardware, its system and their versions
sysObjectID|system.2|oid|r|The number its maker gave this kind of device
sysUpTime|system.3|ticks|r|How long ago its SNMP agent started
sysContact|system.4|text|w|Who looks after the device, and how they are reached
sysName|system.5|text|w|The name of the device, by custom its full domain name
sysLocation|system.6|text|w|Where the device is, as a room and a rack
sysServices|system.7|integer|r|The layers it serves, as a sum: 2 for a switch, 4 for a router, 72 for a host
sysORLastChange|system.8|ticks|r|When the list of what the agent supports last changed
sysORTable|system.9|table|-|What the agent supports
sysOREntry|sysORTable.1|row|-|One thing the agent supports||sysORIndex
sysORIndex|sysOREntry.1|integer|-|The number of the row
sysORID|sysOREntry.2|oid|r|The number of what it supports
sysORDescr|sysOREntry.3|text|r|What it supports, in words
sysORUpTime|sysOREntry.4|ticks|r|When it began to support it
snmp|mib-2.11||-|What the agent was asked and answered
snmpInPkts|snmp.1|counter|r|Messages it received
snmpOutPkts|snmp.2|counter|r|Messages it sent
snmpInBadVersions|snmp.3|counter|r|Messages of a version it does not speak
snmpInBadCommunityNames|snmp.4|counter|r|Messages with a community it does not know
snmpInBadCommunityUses|snmp.5|counter|r|Messages that asked what their community may not
snmpInASNParseErrs|snmp.6|counter|r|Messages it could not read
snmpEnableAuthenTraps|snmp.30|integer|w|Whether it tells of messages with a wrong community|enabled=1, disabled=2
#IF-MIB
interfaces|mib-2.2||-|The ports and other interfaces
ifNumber|interfaces.1|integer|r|How many interfaces there are
ifTable|interfaces.2|table|-|The interfaces
ifEntry|ifTable.1|row|-|One interface||ifIndex
ifIndex|ifEntry.1|integer|r|The number of the interface
ifDescr|ifEntry.2|text|r|What the interface is, as its device calls it
ifType|ifEntry.3|integer|r|What kind of interface it is|other=1, ethernetCsmacd=6, iso88025TokenRing=9, ppp=23, softwareLoopback=24, slip=28, frameRelay=32, atm=37, propVirtual=53, propMultiplexor=54, ieee80211=71, sonet=39, l2vlan=135, l3ipvlan=136, tunnel=131, ieee8023adLag=161, bridge=209, adsl=94, vdsl=97, usb=160, opticalTransport=196
ifMtu|ifEntry.4|integer|r|The largest packet it carries|||octets
ifSpeed|ifEntry.5|gauge|r|Its speed; ifHighSpeed says one above 4 Gbit/s|||bit/s
ifPhysAddress|ifEntry.6|mac|r|Its hardware address
ifAdminStatus|ifEntry.7|integer|w|Whether it should be up: this switches it on and off|up=1, down=2, testing=3
ifOperStatus|ifEntry.8|integer|r|Whether it is up|up=1, down=2, testing=3, unknown=4, dormant=5, notPresent=6, lowerLayerDown=7
ifLastChange|ifEntry.9|ticks|r|When it last went up or down
ifInOctets|ifEntry.10|counter|r|Octets it received|||octets
ifInUcastPkts|ifEntry.11|counter|r|Packets it received for one device
ifInNUcastPkts|ifEntry.12|counter|r|Packets it received for several devices
ifInDiscards|ifEntry.13|counter|r|Good packets it received and dropped, as for want of room
ifInErrors|ifEntry.14|counter|r|Packets it received with an error
ifInUnknownProtos|ifEntry.15|counter|r|Packets it received of a protocol it does not know
ifOutOctets|ifEntry.16|counter|r|Octets it sent|||octets
ifOutUcastPkts|ifEntry.17|counter|r|Packets it was asked to send to one device
ifOutNUcastPkts|ifEntry.18|counter|r|Packets it was asked to send to several devices
ifOutDiscards|ifEntry.19|counter|r|Good packets it dropped in place of sending them
ifOutErrors|ifEntry.20|counter|r|Packets it could not send for an error
ifOutQLen|ifEntry.21|gauge|r|Packets that wait to be sent
ifSpecific|ifEntry.22|oid|r|Where more is said of this kind of interface
ifMIB|mib-2.31||-|More of the interfaces
ifMIBObjects|ifMIB.1||-|More of the interfaces
ifXTable|ifMIBObjects.1|table|-|More of each interface
ifXEntry|ifXTable.1|row|-|More of one interface||ifIndex
ifName|ifXEntry.1|text|r|The short name of the interface, as Gi0/1
ifInMulticastPkts|ifXEntry.2|counter|r|Multicast packets it received
ifInBroadcastPkts|ifXEntry.3|counter|r|Broadcast packets it received
ifOutMulticastPkts|ifXEntry.4|counter|r|Multicast packets it was asked to send
ifOutBroadcastPkts|ifXEntry.5|counter|r|Broadcast packets it was asked to send
ifHCInOctets|ifXEntry.6|counter64|r|Octets it received, in 64 bits|||octets
ifHCInUcastPkts|ifXEntry.7|counter64|r|Packets it received for one device, in 64 bits
ifHCInMulticastPkts|ifXEntry.8|counter64|r|Multicast packets it received, in 64 bits
ifHCInBroadcastPkts|ifXEntry.9|counter64|r|Broadcast packets it received, in 64 bits
ifHCOutOctets|ifXEntry.10|counter64|r|Octets it sent, in 64 bits|||octets
ifHCOutUcastPkts|ifXEntry.11|counter64|r|Packets it was asked to send to one device, in 64 bits
ifHCOutMulticastPkts|ifXEntry.12|counter64|r|Multicast packets it was asked to send, in 64 bits
ifHCOutBroadcastPkts|ifXEntry.13|counter64|r|Broadcast packets it was asked to send, in 64 bits
ifLinkUpDownTrapEnable|ifXEntry.14|integer|w|Whether it tells when the interface goes up or down|enabled=1, disabled=2
ifHighSpeed|ifXEntry.15|gauge|r|Its speed in millions of bits a second|||Mbit/s
ifPromiscuousMode|ifXEntry.16|integer|w|Whether it takes every packet it sees|true=1, false=2
ifConnectorPresent|ifXEntry.17|integer|r|Whether it has a plug of its own|true=1, false=2
ifAlias|ifXEntry.18|text|w|The name a person gave the interface, as what is plugged in
ifCounterDiscontinuityTime|ifXEntry.19|ticks|r|When its counters last began again
ifStackTable|ifMIBObjects.2|table|-|Which interfaces run on top of which
ifStackEntry|ifStackTable.1|row|-|One interface on top of another||ifStackHigherLayer, ifStackLowerLayer
ifStackHigherLayer|ifStackEntry.1|integer|-|The interface on top
ifStackLowerLayer|ifStackEntry.2|integer|-|The interface under it
ifStackStatus|ifStackEntry.3|integer|w|The state of the row|ROW
#IP-MIB
ip|mib-2.4||-|The internet protocol
ipForwarding|ip.1|integer|w|Whether it sends packets on, as a router does|forwarding=1, notForwarding=2
ipDefaultTTL|ip.2|integer|w|How many routers a packet of its own may pass
ipInReceives|ip.3|counter|r|Packets it received
ipInHdrErrors|ip.4|counter|r|Packets with an error in their header
ipInAddrErrors|ip.5|counter|r|Packets for an address that is not valid here
ipForwDatagrams|ip.6|counter|r|Packets it sent on
ipInUnknownProtos|ip.7|counter|r|Packets of a protocol it does not know
ipInDiscards|ip.8|counter|r|Good packets it dropped
ipInDelivers|ip.9|counter|r|Packets it handed to a protocol of its own
ipOutRequests|ip.10|counter|r|Packets its own protocols sent
ipOutDiscards|ip.11|counter|r|Good packets it dropped in place of sending them
ipOutNoRoutes|ip.12|counter|r|Packets it knew no way for
ipReasmTimeout|ip.13|integer|r|How long it waits for the rest of a packet|||s
ipReasmFails|ip.16|counter|r|Packets it could not put together
ipFragFails|ip.18|counter|r|Packets it could not split
ipAddrTable|ip.20|table|-|The addresses of the device
ipAddrEntry|ipAddrTable.1|row|-|One address||ipAdEntAddr
ipAdEntAddr|ipAddrEntry.1|address|r|The address
ipAdEntIfIndex|ipAddrEntry.2|integer|r|The interface it is on
ipAdEntNetMask|ipAddrEntry.3|address|r|Its subnet mask
ipAdEntBcastAddr|ipAddrEntry.4|integer|r|The last bit of its broadcast address
ipAdEntReasmMaxSize|ipAddrEntry.5|integer|r|The largest packet it puts together
ipRouteTable|ip.21|table|-|The routes
ipRouteEntry|ipRouteTable.1|row|-|One route||ipRouteDest
ipRouteDest|ipRouteEntry.1|address|w|Where it leads; 0.0.0.0 is the way to everywhere else
ipRouteIfIndex|ipRouteEntry.2|integer|w|The interface it leaves by
ipRouteMetric1|ipRouteEntry.3|integer|w|How far it is
ipRouteNextHop|ipRouteEntry.7|address|w|The next router
ipRouteType|ipRouteEntry.8|integer|w|What kind of route it is|other=1, invalid=2, direct=3, indirect=4
ipRouteProto|ipRouteEntry.9|integer|r|How it was learned|other=1, local=2, netmgmt=3, icmp=4, egp=5, ggp=6, hello=7, rip=8, isis=9, esis=10, ciscoIgrp=11, bbnSpfIgp=12, ospf=13, bgp=14
ipRouteAge|ipRouteEntry.10|integer|w|How long ago it was last confirmed|||s
ipRouteMask|ipRouteEntry.11|address|w|Its mask
ipNetToMediaTable|ip.22|table|-|The hardware addresses it knows of its neighbours
ipNetToMediaEntry|ipNetToMediaTable.1|row|-|One neighbour||ipNetToMediaIfIndex, ipNetToMediaNetAddress
ipNetToMediaIfIndex|ipNetToMediaEntry.1|integer|w|The interface it is on
ipNetToMediaPhysAddress|ipNetToMediaEntry.2|mac|w|Its hardware address
ipNetToMediaNetAddress|ipNetToMediaEntry.3|address|w|Its IP address
ipNetToMediaType|ipNetToMediaEntry.4|integer|w|How it is known|other=1, invalid=2, dynamic=3, static=4
icmp|mib-2.5||-|The messages of the network itself, as those of ping
icmpInMsgs|icmp.1|counter|r|Messages it received
icmpInErrors|icmp.2|counter|r|Messages with an error
icmpInDestUnreachs|icmp.3|counter|r|Messages that something was not reached
icmpInEchos|icmp.8|counter|r|Pings it received
icmpOutMsgs|icmp.14|counter|r|Messages it sent
icmpOutEchoReps|icmp.22|counter|r|Pings it answered
#TCP-MIB
tcp|mib-2.6||-|TCP connections
tcpMaxConn|tcp.4|integer|r|How many connections it may have; -1 where that is not fixed
tcpActiveOpens|tcp.5|counter|r|Connections it opened
tcpPassiveOpens|tcp.6|counter|r|Connections others opened to it
tcpAttemptFails|tcp.7|counter|r|Connections that did not come about
tcpEstabResets|tcp.8|counter|r|Connections that were broken off
tcpCurrEstab|tcp.9|gauge|r|Connections there are now
tcpInSegs|tcp.10|counter|r|Segments it received
tcpOutSegs|tcp.11|counter|r|Segments it sent
tcpRetransSegs|tcp.12|counter|r|Segments it had to send again
tcpConnTable|tcp.13|table|-|The connections
tcpConnEntry|tcpConnTable.1|row|-|One connection||tcpConnLocalAddress, tcpConnLocalPort, tcpConnRemAddress, tcpConnRemPort
tcpConnState|tcpConnEntry.1|integer|w|Its state; deleteTCB breaks it off|closed=1, listen=2, synSent=3, synReceived=4, established=5, finWait1=6, finWait2=7, closeWait=8, lastAck=9, closing=10, timeWait=11, deleteTCB=12
tcpConnLocalAddress|tcpConnEntry.2|address|r|The address on this side
tcpConnLocalPort|tcpConnEntry.3|integer|r|The port on this side
tcpConnRemAddress|tcpConnEntry.4|address|r|The address on the other side
tcpConnRemPort|tcpConnEntry.5|integer|r|The port on the other side
tcpInErrs|tcp.14|counter|r|Segments it received with an error
tcpOutRsts|tcp.15|counter|r|Segments that break a connection off
#UDP-MIB
udp|mib-2.7||-|UDP datagrams
udpInDatagrams|udp.1|counter|r|Datagrams it received
udpNoPorts|udp.2|counter|r|Datagrams for a port nobody listens at
udpInErrors|udp.3|counter|r|Datagrams it could not hand on
udpOutDatagrams|udp.4|counter|r|Datagrams it sent
udpTable|udp.5|table|-|The ports it listens at
udpEntry|udpTable.1|row|-|One port||udpLocalAddress, udpLocalPort
udpLocalAddress|udpEntry.1|address|r|The address it listens at
udpLocalPort|udpEntry.2|integer|r|The port it listens at
#BRIDGE-MIB
dot1dBridge|mib-2.17||-|What a switch does between its ports
dot1dBase|dot1dBridge.1||-|The switch as a whole
dot1dBaseBridgeAddress|dot1dBase.1|mac|r|The hardware address of the switch
dot1dBaseNumPorts|dot1dBase.2|integer|r|How many ports it switches between
dot1dStp|dot1dBridge.2||-|The spanning tree, which keeps loops out
dot1dStpPriority|dot1dStp.2|integer|w|How readily it becomes the root: the lowest number does
dot1dStpDesignatedRoot|dot1dStp.5|hex|r|The switch that is the root
dot1dStpRootCost|dot1dStp.6|integer|r|How far the root is
dot1dStpTopChanges|dot1dStp.4|counter|r|How often the tree changed
dot1dTp|dot1dBridge.4||-|Which device is behind which port
dot1dTpAgingTime|dot1dTp.2|integer|w|How long a device is remembered|||s
dot1dTpFdbTable|dot1dTp.3|table|-|The devices it saw
dot1dTpFdbEntry|dot1dTpFdbTable.1|row|-|One device||dot1dTpFdbAddress
dot1dTpFdbAddress|dot1dTpFdbEntry.1|mac|r|Its hardware address
dot1dTpFdbPort|dot1dTpFdbEntry.2|integer|r|The port it is behind
dot1dTpFdbStatus|dot1dTpFdbEntry.3|integer|r|How it is known|other=1, invalid=2, learned=3, self=4, mgmt=5
#HOST-RESOURCES-MIB
host|mib-2.25||-|A computer: its memory, disks, processors and programs
hrSystem|host.1||-|The computer as a whole
hrSystemUptime|hrSystem.1|ticks|r|How long ago the computer started
hrSystemDate|hrSystem.2|moment|w|What its clock says
hrSystemInitialLoadParameters|hrSystem.4|text|w|What it was started with
hrSystemNumUsers|hrSystem.5|gauge|r|How many sessions of people there are
hrSystemProcesses|hrSystem.6|gauge|r|How many programs run
hrSystemMaxProcesses|hrSystem.7|integer|r|How many programs may run; 0 where that is not fixed
hrStorage|host.2||-|Its memory and disks
hrMemorySize|hrStorage.2|integer|r|How much memory it has|||KB
hrStorageTable|hrStorage.3|table|-|Its memory and disks
hrStorageEntry|hrStorageTable.1|row|-|A disk or a kind of memory||hrStorageIndex
hrStorageIndex|hrStorageEntry.1|integer|r|The number of the row
hrStorageType|hrStorageEntry.2|oid|r|What kind of storage it is
hrStorageDescr|hrStorageEntry.3|text|r|What it is called, as /var
hrStorageAllocationUnits|hrStorageEntry.4|integer|r|How large the blocks are it is counted in|||octets
hrStorageSize|hrStorageEntry.5|integer|w|How large it is, in blocks
hrStorageUsed|hrStorageEntry.6|integer|r|How much of it is taken, in blocks
hrStorageAllocationFailures|hrStorageEntry.7|counter|r|How often there was no room
hrDevice|host.3||-|What it is made of
hrDeviceTable|hrDevice.2|table|-|Its parts
hrDeviceEntry|hrDeviceTable.1|row|-|One part||hrDeviceIndex
hrDeviceIndex|hrDeviceEntry.1|integer|r|The number of the row
hrDeviceType|hrDeviceEntry.2|oid|r|What kind of part it is
hrDeviceDescr|hrDeviceEntry.3|text|r|What it is
hrDeviceID|hrDeviceEntry.4|oid|r|The number of its product
hrDeviceStatus|hrDeviceEntry.5|integer|r|How it does|unknown=1, running=2, warning=3, testing=4, down=5
hrDeviceErrors|hrDeviceEntry.6|counter|r|How many errors it had
hrProcessorTable|hrDevice.3|table|-|Its processors
hrProcessorEntry|hrProcessorTable.1|row|-|One processor||hrDeviceIndex
hrProcessorFrwID|hrProcessorEntry.1|oid|r|Its firmware
hrProcessorLoad|hrProcessorEntry.2|integer|r|How busy it was over the last minute|||%
hrPrinterTable|hrDevice.5|table|-|Its printers
hrPrinterEntry|hrPrinterTable.1|row|-|One printer||hrDeviceIndex
hrPrinterStatus|hrPrinterEntry.1|integer|r|What it does|other=1, unknown=2, idle=3, printing=4, warmup=5
hrSWRun|host.4||-|The programs that run
hrSWRunTable|hrSWRun.2|table|-|The programs that run
hrSWRunEntry|hrSWRunTable.1|row|-|One program||hrSWRunIndex
hrSWRunIndex|hrSWRunEntry.1|integer|r|Its number
hrSWRunName|hrSWRunEntry.2|text|r|What it is called
hrSWRunID|hrSWRunEntry.3|oid|r|The number of its product
hrSWRunPath|hrSWRunEntry.4|text|r|Where it was started from
hrSWRunParameters|hrSWRunEntry.5|text|r|What it was started with
hrSWRunType|hrSWRunEntry.6|integer|r|What kind of program it is|unknown=1, operatingSystem=2, deviceDriver=3, application=4
hrSWRunStatus|hrSWRunEntry.7|integer|w|What it does; invalid ends it|running=1, runnable=2, notRunnable=3, invalid=4
#UPS-MIB
upsMIB|mib-2.33||-|A power supply with a battery
upsObjects|upsMIB.1||-|A power supply with a battery
upsIdent|upsObjects.1||-|Which one it is
upsIdentManufacturer|upsIdent.1|text|r|Who made it
upsIdentModel|upsIdent.2|text|r|Its model
upsIdentName|upsIdent.5|text|w|Its name
upsIdentAttachedDevices|upsIdent.6|text|w|What is plugged into it
upsBattery|upsObjects.2||-|Its battery
upsBatteryStatus|upsBattery.1|integer|r|How the battery does|unknown=1, batteryNormal=2, batteryLow=3, batteryDepleted=4
upsSecondsOnBattery|upsBattery.2|integer|r|How long it has run on its battery|||s
upsEstimatedMinutesRemaining|upsBattery.3|integer|r|How long the battery lasts|||min
upsEstimatedChargeRemaining|upsBattery.4|integer|r|How full the battery is|||%
upsBatteryVoltage|upsBattery.5|integer|r|Its voltage, in tenths of a volt
upsBatteryTemperature|upsBattery.7|integer|r|How warm it is|||°C
upsOutput|upsObjects.4||-|What it gives
upsOutputSource|upsOutput.1|integer|r|Where the power comes from|other=1, none=2, normal=3, bypass=4, battery=5, booster=6, reducer=7
upsOutputFrequency|upsOutput.2|integer|r|Its frequency, in tenths of a hertz
upsOutputTable|upsOutput.4|table|-|What it gives on each line
upsOutputEntry|upsOutputTable.1|row|-|One line||upsOutputLineIndex
upsOutputLineIndex|upsOutputEntry.1|integer|-|The number of the line
upsOutputVoltage|upsOutputEntry.2|integer|r|Its voltage|||V
upsOutputCurrent|upsOutputEntry.3|integer|r|Its current, in tenths of an ampere
upsOutputPower|upsOutputEntry.4|integer|r|Its power|||W
upsOutputPercentLoad|upsOutputEntry.5|integer|r|How much of what it can give is asked|||%
upsAlarm|upsObjects.6||-|What it warns of
upsAlarmsPresent|upsAlarm.1|gauge|r|How many warnings there are
#ENTITY-MIB
entityMIB|mib-2.47||-|The parts a device is made of
entityMIBObjects|entityMIB.1||-|The parts a device is made of
entityPhysical|entityMIBObjects.1||-|The parts that can be touched
entPhysicalTable|entityPhysical.1|table|-|Its chassis, modules, fans, power supplies and sensors
entPhysicalEntry|entPhysicalTable.1|row|-|One part||entPhysicalIndex
entPhysicalIndex|entPhysicalEntry.1|integer|-|The number of the part
entPhysicalDescr|entPhysicalEntry.2|text|r|What it is
entPhysicalVendorType|entPhysicalEntry.3|oid|r|The number its maker gave this kind of part
entPhysicalContainedIn|entPhysicalEntry.4|integer|r|The part it is in; 0 for none
entPhysicalClass|entPhysicalEntry.5|integer|r|What kind of part it is|other=1, unknown=2, chassis=3, backplane=4, container=5, powerSupply=6, fan=7, sensor=8, module=9, port=10, stack=11, cpu=12
entPhysicalParentRelPos|entPhysicalEntry.6|integer|r|Its place in the part it is in
entPhysicalName|entPhysicalEntry.7|text|r|Its name
entPhysicalHardwareRev|entPhysicalEntry.8|text|r|The version of its hardware
entPhysicalFirmwareRev|entPhysicalEntry.9|text|r|The version of its firmware
entPhysicalSoftwareRev|entPhysicalEntry.10|text|r|The version of its software
entPhysicalSerialNum|entPhysicalEntry.11|text|w|Its serial number
entPhysicalMfgName|entPhysicalEntry.12|text|r|Who made it
entPhysicalModelName|entPhysicalEntry.13|text|r|Its model
entPhysicalAlias|entPhysicalEntry.14|text|w|The name a person gave it
entPhysicalAssetID|entPhysicalEntry.15|text|w|Its number in the books of who owns it
entPhysicalIsFRU|entPhysicalEntry.16|integer|r|Whether it can be replaced where it stands|true=1, false=2
#UCD-SNMP-MIB
ucdavis|enterprises.2021||-|What Net-SNMP adds of a Unix or Linux computer
memory|ucdavis.4||-|Its memory
memTotalSwap|memory.3|integer|r|How much memory it keeps on disk|||KB
memAvailSwap|memory.4|integer|r|How much of that is free|||KB
memTotalReal|memory.5|integer|r|How much memory it has|||KB
memAvailReal|memory.6|integer|r|How much of it is free|||KB
memBuffer|memory.14|integer|r|Memory it uses as buffers|||KB
memCached|memory.15|integer|r|Memory it keeps files in|||KB
dskTable|ucdavis.9|table|-|The disks it watches
dskEntry|dskTable.1|row|-|One disk||dskIndex
dskIndex|dskEntry.1|integer|r|The number of the row
dskPath|dskEntry.2|text|r|Where the disk is, as /
dskTotal|dskEntry.6|integer|r|How large it is|||KB
dskAvail|dskEntry.7|integer|r|How much of it is free|||KB
dskUsed|dskEntry.8|integer|r|How much of it is taken|||KB
dskPercent|dskEntry.9|integer|r|How much of it is taken, of all of it|||%
laTable|ucdavis.10|table|-|How busy it is
laEntry|laTable.1|row|-|How busy it was over a time||laIndex
laIndex|laEntry.1|integer|r|The number of the row
laNames|laEntry.2|text|r|Over how long: Load-1, Load-5 and Load-15 are minutes
laLoad|laEntry.3|text|r|How many programs ran or waited to
laLoadInt|laEntry.5|integer|r|The same in hundredths
systemStats|ucdavis.11||-|What its processor does
ssCpuUser|systemStats.9|integer|r|Its programs|||%
ssCpuSystem|systemStats.10|integer|r|Its system|||%
ssCpuIdle|systemStats.11|integer|r|Nothing|||%
`;

const ACCESS: Readonly<Record<string, Access>> = { r: 'read', w: 'write', '-': 'none' };
const numberFrom = (known: ReadonlyMap<string, string>, said: string): string => {
  const dot = said.lastIndexOf('.');
  const parent = known.get(said.slice(0, dot));
  return parent === undefined ? said : `${parent}${said.slice(dot)}`;
};
let made: readonly MibObject[] | undefined;
/** The objects the tool knows by itself, made once. */
export function catalogue(): readonly MibObject[] {
  if (made) {
    return made;
  }
  const known = new Map<string, string>();
  const objects: MibObject[] = [];
  let module = 'SNMPv2-SMI';
  for (const line of LINES.trim().split('\n')) {
    if (line.startsWith('#')) {
      module = line.slice(1);
      continue;
    }
    const [name, number, is, access, about, values, index, unit] = leading(line.split('|'), 5);
    const oid = numberFrom(known, number);
    known.set(name, oid);
    objects.push({
      name,
      oid,
      module,
      access: present(ACCESS[access], 'ACCESS[access]'),
      about,
      ...(is ? { is } : {}),
      ...(values ? { values: values === 'ROW' ? ROW_STATUS : values } : {}),
      ...(index ? { index } : {}),
      ...(unit ? { unit } : {}),
    });
  }
  made = objects;
  return made;
}
