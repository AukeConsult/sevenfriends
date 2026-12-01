import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { takeLaunch } from './app/core/launch';

takeLaunch(); // started by a tap on a notification (Android app): the router starts at its page

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
