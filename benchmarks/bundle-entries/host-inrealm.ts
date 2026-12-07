import { createHost } from '@nextmd/host'; import { NextMDView, mount } from '@nextmd/renderer-react'; console.log(createHost, NextMDView, mount);
// `mount` is the in-realm entry for hosts that are not React apps: it is what brings react-dom into the budgeted host (2.7.6.3.6). Referencing only `NextMDView` would let the bundler
// drop react-dom once the packages declare `sideEffects: false`, silently shrinking the measured unit without any real saving.
