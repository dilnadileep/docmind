import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { MessageSource } from '../../../core/models/chat.model';
import { MessageSourcesComponent } from './message-sources.component';

describe('MessageSourcesComponent', () => {
  let fixture: ComponentFixture<MessageSourcesComponent>;
  let router: Router;

  const sampleSources: ReadonlyArray<MessageSource> = [
    {
      chunk_id: 'c1',
      page_number: 2,
      snippet: 'DocMind uses pgvector HNSW cosine distance.',
      score: 0.87,
    },
    {
      chunk_id: 'c2',
      page_number: 5,
      snippet: 'Angular 19 standalone components.',
      score: 0.72,
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MessageSourcesComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(MessageSourcesComponent);
    fixture.componentRef.setInput('documentId', 'doc-42');
    fixture.componentRef.setInput('sources', sampleSources);
    fixture.detectChanges();
  });

  it('should render page labels, snippets, and navigate with page query parameter on click', () => {
    const navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Page 2');
    expect(host.textContent).toContain('Page 5');
    expect(host.textContent).toContain('DocMind uses pgvector HNSW cosine distance.');

    const buttons = host.querySelectorAll('.source-chip');
    expect(buttons.length).toBe(2);
    (buttons[0] as HTMLButtonElement).click();

    expect(navigateSpy).toHaveBeenCalledWith(['/documents', 'doc-42'], {
      queryParams: { page: 2 },
    });
  });

  it('should render nothing when sources is empty', () => {
    fixture.componentRef.setInput('sources', []);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.sources-section')).toBeNull();
  });
});
