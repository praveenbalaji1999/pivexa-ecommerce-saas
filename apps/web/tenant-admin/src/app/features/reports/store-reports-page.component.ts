import { Component } from '@angular/core';
import { ChannelAnalyticsViewComponent } from './channel-analytics-view.component';

@Component({
  selector: 'pvx-ta-store-reports',
  standalone: true,
  imports: [ChannelAnalyticsViewComponent],
  template: `<pvx-ta-channel-analytics channel="STORE" />`,
})
export class StoreReportsPageComponent {}
