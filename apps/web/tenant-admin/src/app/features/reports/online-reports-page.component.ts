import { Component } from '@angular/core';
import { ChannelAnalyticsViewComponent } from './channel-analytics-view.component';

@Component({
  selector: 'pvx-ta-online-reports',
  standalone: true,
  imports: [ChannelAnalyticsViewComponent],
  template: `<pvx-ta-channel-analytics channel="ONLINE" />`,
})
export class OnlineReportsPageComponent {}
