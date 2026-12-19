<!-- ded: 0.2 designer: etalii/hierarchical-requirement -->
<!-- last: ITEM-0005 REQ-0009 -->
# Requirements of the app

## Requirements

- ITEM-0001 Every visit is closed the first time, with proof that it was done
  The one sentence everything below has to serve.
  - ITEM-0002 A technician works the whole day without a signal #must
    - REQ-0001 The planning day opens in full with no connection #must state:done
    - REQ-0002 A closed visit waits on the device through any number of restarts #must state:done
    - REQ-0003 The planning says how many visits wait to be sent #should state:done
  - ITEM-0003 A visit is closed only with what proves it was done #must
    - REQ-0004 A meter exchange asks for a photo before and after the work #must state:accepted
    - REQ-0005 Photos are sent after every visit that waits #should state:accepted
    - REQ-0006 A meter is read by its camera, without typing the number #could state:proposed
  - ITEM-0004 Every step takes one hand, with gloves on #must
    - REQ-0007 Buttons are at least 12 mm high #must state:done
    - REQ-0008 Every screen reads in daylight and in a dark cellar #should state:proposed
  - ITEM-0005 The planners own the order of the day #must
    - REQ-0009 A technician who changes the order says why #should state:proposed

## Assessments
