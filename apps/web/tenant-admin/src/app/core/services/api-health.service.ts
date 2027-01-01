import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiSuccessResponse, HealthCheckDto } from '@pivexa/api-contracts';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ApiHealthService {
  private readonly http = inject(HttpClient);

  getHealth(): Observable<HealthCheckDto> {
    return this.http
      .get<ApiSuccessResponse<HealthCheckDto>>(`${environment.apiBaseUrl}/health`)
      .pipe(map((res) => res.data));
  }
}
