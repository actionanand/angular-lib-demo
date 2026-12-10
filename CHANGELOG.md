# Changelog

## 14.0.0

- Upgrade the four libraries and demo to Angular 14.2.12, keeping their NgModules and public APIs.
- Build against local packages by their public scoped names. The input library uses svg-icon 14 as a peer.
- Package libraries using partial Ivy with typings, README files and MIT licenses.
- Add workspace build, test, packaging and release preparation commands.

Version 14.0.0 is a historical compatibility release for Angular 14.2.12 through the end of the 14.2 patch line. Angular 14 is no longer officially supported. Angular builds with Node.js `^14.15.0 || ^16.10.0`. Use Node.js 16.20.2 for local development.
