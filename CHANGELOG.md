# Changelog

## 15.0.0

- Upgrade the four libraries and demo to Angular 15.2.10 and TypeScript 4.9.5.
- Keep NgModule bootstrapping, public package entry points, and partial Ivy compilation. The input library now requires svg-icon 15 as a peer.

Version 15.0.0 targets Angular 15.2.10 through the end of the 15.2 patch line. Angular 15 is a historical compatibility release and is out of support. Angular's historical Node.js range is `^14.20.0 || ^16.13.0 || ^18.10.0`. This workspace now requires Node.js `^18.10.0` because its locked Browserslist dependencies require Node.js 18 or newer. Use Node.js 18.20.8 (`.nvmrc`) for workspace development and CI.

## 14.0.0

- Upgrade the four libraries and demo to Angular 14.2.12, keeping their NgModules and public APIs.
- Build against local packages by their public scoped names. The input library uses svg-icon 14 as a peer.
- Package libraries using partial Ivy with typings, README files and MIT licenses.
- Add workspace build, test, packaging and release preparation commands.

Version 14.0.0 is a historical compatibility release for Angular 14.2.12 through the end of the 14.2 patch line. Angular 14 is no longer officially supported. Angular builds with Node.js `^14.15.0 || ^16.10.0`. Use Node.js 16.20.2 for local development.
