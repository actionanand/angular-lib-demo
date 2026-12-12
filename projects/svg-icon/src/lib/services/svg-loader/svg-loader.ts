import { Observable } from 'rxjs';
import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export abstract class SvgLoader {
	abstract getSvg(url: string): Observable<string>;
}

@Service({ autoProvided: false })
export class SvgHttpLoader extends SvgLoader {

	private readonly http = inject(HttpClient);

	getSvg(url: string): Observable<string> {
		return this.http.get(url, { responseType: 'text' });
	}
}