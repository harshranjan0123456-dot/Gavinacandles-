import { useEffect, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { Camera, CheckCircle2, Loader2, ShieldCheck, Star, X } from 'lucide-react';
import { db } from '../lib/firebase';
import {
  MAX_REVIEW_IMAGES,
  compressReviewImages,
  estimateDataUrlsKB,
  formatReviewerName,
} from '../lib/reviewMedia';
import type { OrderRecord, ProductReview } from '../types/store';

export interface ReviewTargetProduct {
  prodId: string;
  name: string;
  label?: string;
  image?: string;
}

interface ReviewModalProps {
  order: OrderRecord;
  product: ReviewTargetProduct;
  existingReview?: ProductReview;
  onClose: () => void;
  onSaved: (review: ProductReview) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

export default function ReviewModal({
  order,
  product,
  existingReview,
  onClose,
  onSaved,
  onNotify,
}: ReviewModalProps) {
  const [rating, setRating] = useState<number>(existingReview?.rating || 5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [title, setTitle] = useState<string>(existingReview?.title || '');
  const [comment, setComment] = useState<string>(existingReview?.comment || '');
  const [images, setImages] = useState<string[]>(existingReview?.images || []);
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, submitting]);

  const activeStar = hoverRating || rating;
  const orderDocId = order.id || order.orderId;
  const totalKB = estimateDataUrlsKB(images);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setErrorMsg('');
    setCompressing(true);
    try {
      const result = await compressReviewImages(files, images);
      setImages(result.images);
      if (result.errorMsg) {
        setErrorMsg(result.errorMsg);
      } else if (result.skippedCount > 0) {
        setErrorMsg(`Maximum ${MAX_REVIEW_IMAGES} photos allowed per review.`);
      }
    } catch {
      setErrorMsg('Could not process one or more photos. Please try JPG, PNG, or WebP.');
    } finally {
      setCompressing(false);
    }
  };

  const handleRemoveImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanComment = comment.trim();

    if (rating < 1 || rating > 5) {
      setErrorMsg('Please select a star rating between 1 and 5.');
      return;
    }
    if (cleanTitle.length < 2) {
      setErrorMsg('Please add a short review title (at least 2 characters).');
      return;
    }
    if (cleanComment.length < 5) {
      setErrorMsg('Please share a few words about the product (at least 5 characters).');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);

    const reviewId = `${orderDocId}_${product.prodId}`;
    const now = Date.now();
    const payload: ProductReview = {
      id: reviewId,
      productId: product.prodId,
      orderId: orderDocId,
      reviewerName: existingReview?.reviewerName || formatReviewerName(order.customer),
      rating: Math.round(rating),
      title: cleanTitle.slice(0, 100),
      comment: cleanComment.slice(0, 1200),
      images: images.slice(0, MAX_REVIEW_IMAGES),
      verifiedPurchase: true,
      helpfulCount: existingReview?.helpfulCount || 0,
      createdAt: existingReview?.createdAt || now,
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'reviews', reviewId), {
        productId: payload.productId,
        orderId: payload.orderId,
        reviewerName: payload.reviewerName,
        rating: payload.rating,
        title: payload.title,
        comment: payload.comment,
        images: payload.images,
        verifiedPurchase: payload.verifiedPurchase,
        helpfulCount: payload.helpfulCount,
        createdAt: payload.createdAt,
        updatedAt: payload.updatedAt,
      });
      onSaved(payload);
      onNotify(
        existingReview
          ? 'Your review has been updated. Thank you!'
          : 'Thank you for sharing your review!',
        'success',
      );
      onClose();
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'permission-denied') {
        setErrorMsg(
          'Could not submit review right now. Make sure the order is marked Delivered and updated Firestore Rules are published.',
        );
      } else if (code === 'invalid-argument' || code === 'resource-exhausted') {
        setErrorMsg('Photos are too large to save together. Remove 1 photo and try again.');
      } else {
        setErrorMsg('Could not save your review. Please check your connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-[#14110f]/70 p-3 sm:p-5 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Rate and review ${product.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="relative my-auto w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-[#e4ddd3] bg-[#faf8f5] shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#e4ddd3] bg-[#faf8f5] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            {product.image && (
              <img
                src={product.image}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="h-12 w-12 shrink-0 rounded-lg border border-[#e4ddd3] object-cover bg-[#f2ede6]"
              />
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#9c722c]">
                {existingReview ? 'Edit Your Review' : 'Write a Review'}
              </p>
              <h2 className="truncate font-display text-xl font-semibold text-[#1f1a17]">
                {product.name}
              </h2>
              <p className="text-[11px] text-[#6b6058] tabular-nums">
                Order #{order.orderId || order.id}
                {product.label ? ` · ${product.label}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close review modal"
            className="rounded-full p-1.5 text-[#6b6058] hover:bg-[#f2ede6] hover:text-[#1f1a17] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-5 sm:p-6">
          {/* Star selector */}
          <div>
            <label className="block text-xs font-semibold text-[#1f1a17] mb-2">
              Overall Rating *
            </label>
            <div className="flex items-center gap-2">
              <div
                className="inline-flex items-center gap-1"
                onMouseLeave={() => setHoverRating(0)}
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const filled = star <= activeStar;
                  return (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setHoverRating(star)}
                      onClick={() => setRating(star)}
                      aria-label={`Rate ${star} out of 5 stars`}
                      className="rounded-md p-1 transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b6893a]"
                    >
                      <Star
                        className={`h-8 w-8 transition-colors ${
                          filled
                            ? 'fill-[#d97706] text-[#d97706]'
                            : 'fill-transparent text-[#cfc5b9]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <span className="ml-1 text-sm font-semibold text-[#1f1a17]">
                {RATING_LABELS[activeStar]}
              </span>
            </div>
          </div>

          {/* Review title */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="rev-title" className="text-xs font-semibold text-[#1f1a17]">
                Review Title *
              </label>
              <span className="text-[11px] text-[#8d8278] tabular-nums">{title.length}/100</span>
            </div>
            <input
              id="rev-title"
              type="text"
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Lovely fragrance and clean finish!"
              className="w-full rounded-lg border border-[#e4ddd3] bg-white px-3.5 py-2.5 text-sm focus:border-[#b6893a] focus:outline-none"
            />
          </div>

          {/* Review description */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="rev-comment" className="text-xs font-semibold text-[#1f1a17]">
                How did you like this candle? *
              </label>
              <span className="text-[11px] text-[#8d8278] tabular-nums">{comment.length}/1200</span>
            </div>
            <textarea
              id="rev-comment"
              required
              rows={4}
              maxLength={1200}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share details on scent, burn time, packaging, or gifting experience..."
              className="w-full rounded-lg border border-[#e4ddd3] bg-white px-3.5 py-2.5 text-sm leading-relaxed focus:border-[#b6893a] focus:outline-none"
            />
          </div>

          {/* Customer photos upload */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label className="text-xs font-semibold text-[#1f1a17]">
                Add Photos (optional · up to {MAX_REVIEW_IMAGES})
              </label>
              <span className="text-[11px] text-[#8d8278] tabular-nums">
                {images.length}/{MAX_REVIEW_IMAGES}
                {images.length > 0 ? ` · ~${totalKB} KB` : ' · Max 3 MB each'}
              </span>
            </div>

            {images.length > 0 && (
              <div className="mb-3 grid grid-cols-5 gap-2">
                {images.map((src, idx) => (
                  <div
                    key={idx}
                    className="group relative aspect-square overflow-hidden rounded-lg border border-[#e4ddd3] bg-white"
                  >
                    <img
                      src={src}
                      alt={`Upload preview ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#14110f]/80 text-white hover:bg-red-700 transition-colors"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {images.length < MAX_REVIEW_IMAGES && (
              <label
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#b6893a] bg-white px-4 py-3 text-xs font-medium text-[#1f1a17] transition-colors hover:bg-[#f2ede6] ${
                  compressing ? 'pointer-events-none opacity-60' : ''
                }`}
              >
                {compressing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-[#b6893a]" />
                    <span>Optimizing photos...</span>
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4 text-[#b6893a]" />
                    <span>
                      Upload Photos from Device (JPG, PNG, WebP · up to 3 MB each)
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={compressing || submitting}
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            )}
            <p className="mt-1.5 text-[11px] text-[#8d8278]">
              Photos are automatically compressed for fast loading on the product page.
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          {/* Privacy note */}
          <div className="flex items-center gap-2 text-[11px] text-[#6b6058]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#2e6b3e]" />
            <span>
              Displayed publicly as{' '}
              <strong className="text-[#1f1a17]">
                {existingReview?.reviewerName || formatReviewerName(order.customer)}
              </strong>{' '}
              · Verified Buyer
            </span>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-1 border-t border-[#e4ddd3]">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-[#e4ddd3] px-4 py-2.5 text-xs font-medium text-[#1f1a17] hover:bg-[#f2ede6] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || compressing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1f1a17] px-5 py-2.5 text-xs font-semibold text-[#faf8f5] hover:bg-[#352d27] disabled:opacity-60 transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{existingReview ? 'Update Review' : 'Submit Review'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
