# Angular Material Input(MdInput)

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/).

This angular npm library package allows us to add an icon inside a html input element, which helps better identify common input fields like email, etc.

The default theme of the input is designed to look just like a plain HTML input, including the focus blue border (tab and shift-tab are supported)

# Demo

Here is how the inputs with the icons look like on the screen:

![Demo of ng-ar-md-input](https://raw.githubusercontent.com/actionanand/angular-lib-demo/main/projects/md-input/src/lib/assets/images/ngar-md-in.PNG)

# Installation

This is how to install the components:

```bash
npm install @ng-ar/md-input@15.0.2
```

or 

```bash
yarn add @ng-ar/md-input@15.0.2
```

> Version 15.0.2 targets Angular 15.2.10 through the end of the 15.2 patch line. Angular 15 is a historical compatibility release and is out of support. Angular's historical Node.js range is `^14.20.0 || ^16.13.0 || ^18.10.0`. This workspace now requires Node.js `^18.10.0` because its locked Browserslist dependencies require Node.js 18 or newer. Use Node.js 18.20.8 (`.nvmrc`) for workspace development and CI.

And on your application module:

```ts
import { MdInputModule } from '@ng-ar/md-input';

@NgModule({
  declarations: [ ...],
  imports: [
    BrowserModule,
    ....,
    MdInputModule
],
})
export class AppModule { }
```

Add the following material icon style sheet url to your `index.htlm` file.

```html
<link href = "https://fonts.googleapis.com/icon?family=Material+Icons" rel = "stylesheet">
```


Then we can use the Prime Ng Input in `html` view as below:

```html
<div class="container">
  <h1>Material Icons</h1>
  <div class="form">
    <div class="form-row">
      <label>Normal Input:</label>
      <input type="text" placeholder="Not from lib">
    </div>

    <div class="form-row">
      <label>Email Input:</label>
      <ng-ar-md-input [icon]="'mail'">
        <input class="normal-input" type="email" name="email" placeholder="Please enter your e-mail">
      </ng-ar-md-input>
    </div>

    <div class="form-row">
      <label>Without Input props :</label>
      <ng-ar-md-input>
        <input class="normal-input" type="text" placeholder="Please enter some text">
      </ng-ar-md-input>
    </div>

  </div>
</div>
```

The html core components to be added

```html
  <ng-ar-md-input icon="edit">
    <input type="text" placeholder="please enter your text">
  </ng-ar-md-input>
```
- The inputs receive a prop named `icon` that identifies which material icon we want to apply.
- You can add all the things as per your requirement inside `<input>` html element.
- If you are not providing `icon`, default icon will be applied.
- You can find the available [Material Icons' Symbols](https://fonts.google.com/icons)


Using add-on extra theme

```html
  <div class="form-row md-input-green-theme">
    <label>Playstore Link:</label>
    <ng-ar-md-input icon="android">
      <input class="normal-input" type="url" name="url" placeholder="Playstore app link">
    </ng-ar-md-input>
  </div>
```

- Add `md-input-green-theme` to the ancestor of the selector (say `<ng-ar-md-input></ng-ar-md-input>`), then the particular them will be applied to the child(children).

Sample scss (you can uses css also) used for the demo.

```scss
.container {
  padding-top: 4.1rem;
  padding-bottom: 2rem;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;

  & h1{
    text-align: center;
  }
}

.form-row {
  width:500px;
  margin-bottom: 10px;

  & label {
    width: 157px;
    text-align: right;
    padding-right: 3px;
    display: inline-block;
  }

  & input {
    height: 25px;
  }
}
```

## Workspace development and releases

From the workspace root, run `npm ci`, then `npm start` to build the libraries and serve the demo. Run `npm run validate` for production builds and headless Chrome tests, or `npm run release:prepare` to also pack the libraries into `dist/`. Build and publish svg-icon before input. Publish validated tarballs with `--access public --tag angular-15`; after verifying the published package, promote its release to `latest` while retaining the earlier major-specific tags.

- [Angular 13 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-13)
- [Angular 14 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-14)
- [Angular 15 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-15)
