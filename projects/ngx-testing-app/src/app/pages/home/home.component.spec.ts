import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BgSvgModule } from 'projects/bg-svg/src/public-api';
import { InputModule } from 'projects/input/src/public-api';
import { MdInputModule } from 'projects/md-input/src/public-api';
import { SvgIconModule } from '@ng-ar/svg-icon';

import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  let component: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [HomeComponent],
      imports: [BgSvgModule, InputModule, MdInputModule, SvgIconModule.forRoot(), HttpClientTestingModule]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
