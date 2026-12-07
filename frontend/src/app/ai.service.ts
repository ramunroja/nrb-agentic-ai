
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, timeout } from 'rxjs';

export interface ChatResponse {
  success: boolean;
  model: string;
  answer: string;
  timestamp: string;
}

export interface AIStatus {
  connected: boolean;
  model: string;
  installedModels: string[];
}

export interface UploadResponse {
  success: boolean;
  attachment: {
    originalName: string;
    fileName: string;
    mimeType: string;
    size: number;
    url: string;
    absoluteUrl: string;
  };
}

@Injectable({
  providedIn: 'root'
})
export class AiService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl = 'http://localhost:5000/api';

  sendMessage(message: string): Observable<ChatResponse> {
    return this.http.post<ChatResponse>(
      `${this.apiUrl}/chat`,
      { message }
    ).pipe(
      timeout(120000)
    );
  }

  getStatus(): Observable<AIStatus> {
    return this.http.get<AIStatus>(
      `${this.apiUrl}/ai/status`
    ).pipe(
      timeout(10000)
    );
  }

  uploadFile(file: File): Observable<UploadResponse> {
    const formData = new FormData();
    formData.append('file', file);

    return this.http.post<UploadResponse>(
      `${this.apiUrl}/uploads`,
      formData
    ).pipe(
      timeout(120000)
    );
  }
}
