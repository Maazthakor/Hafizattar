import { useRef } from 'react';
import { ArrowLeft, BookOpen, Clock, X } from 'lucide-react';
import type { BlogPost } from '../data/blogPosts';
import { useFocusTrap } from '../lib/useFocusTrap';
import { RichText } from './RichText';

interface BlogViewProps {
  activeSlug: string | null;
  shopName: string;
  posts: BlogPost[];
  title: string;
  intro: string;
  onSelectPost: (slug: string | null) => void;
  onClose: () => void;
  onShopNow: () => void;
}

export function BlogView({
  activeSlug,
  shopName,
  posts,
  title,
  intro,
  onSelectPost,
  onClose,
  onShopNow,
}: BlogViewProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true, onClose);

  const activePost: BlogPost | undefined = activeSlug
    ? posts.find((p) => p.slug === activeSlug)
    : undefined;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0E0D]/70 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="blog-modal-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-enter bg-[#F9F6F0] border border-[#141715]/15 sm:rounded-2xl max-w-3xl w-full h-full sm:h-auto sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#FFFFFF] border-b border-[#141715]/10 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {activePost && (
              <button
                type="button"
                onClick={() => onSelectPost(null)}
                aria-label="Back to all articles"
                className="w-11 h-11 rounded-lg flex items-center justify-center text-[#141715]/80 hover:bg-[#141715]/5 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#7A5A1A] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                <span>{shopName} Journal</span>
              </p>
              <h2
                id="blog-modal-title"
                className="font-display text-2xl sm:text-3xl font-semibold text-[#141715] leading-tight truncate"
              >
                {activePost ? activePost.title : title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close journal"
            className="w-11 h-11 rounded-lg flex items-center justify-center text-[#141715]/75 hover:bg-[#141715]/5 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-8">
          {!activePost ? (
            <div className="space-y-4">
              {intro && <p className="text-base text-[#141715]/75">{intro}</p>}
              {posts.length === 0 && <p className="text-base text-[#141715]/60">No guides yet.</p>}
              <div className="grid grid-cols-1 gap-4 pt-2">
                {posts.map((post) => (
                  <article
                    key={post.slug}
                    className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5 flex flex-col gap-2"
                  >
                    <div className="flex items-center gap-3 text-xs font-medium text-[#7A5A1A]">
                      <span>{post.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[#141715]/60">
                        <Clock className="w-3.5 h-3.5" />
                        {post.readTime}
                      </span>
                    </div>
                    <h3 className="font-display text-2xl font-semibold text-[#141715]">
                      {post.title}
                    </h3>
                    <p className="text-sm sm:text-base text-[#141715]/75 leading-relaxed">
                      {post.description}
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => onSelectPost(post.slug)}
                        className="btn-secondary text-sm"
                      >
                        Read guide
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ) : (
            <article className="space-y-6 text-base text-[#141715]/85 leading-relaxed">
              <div className="flex items-center gap-3 text-xs font-medium text-[#7A5A1A]">
                <span>{activePost.category}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#141715]/60">{activePost.readTime}</span>
              </div>
              <p className="text-lg text-[#141715]/90 font-medium leading-relaxed">
                {activePost.description}
              </p>
              {activePost.sections.map((section, index) => (
                <section key={index} className="space-y-2.5">
                  {section.heading && (
                    <h3 className="font-display text-2xl font-semibold text-[#141715]">
                      {section.heading}
                    </h3>
                  )}
                  <RichText paragraphs={section.paragraphs} />
                </section>
              ))}
              <div className="pt-6 border-t border-[#141715]/10 flex flex-wrap gap-3">
                <button type="button" onClick={onShopNow} className="btn-primary">
                  Shop Attars
                </button>
                <button
                  type="button"
                  onClick={() => onSelectPost(null)}
                  className="btn-secondary"
                >
                  All Guides
                </button>
              </div>
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
