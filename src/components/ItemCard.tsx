import React, { useState } from 'react';
import {
  Briefcase,
  BookOpen,
  CheckCircle2,
  Clock,
  CreditCard,
  Key,
  Laptop,
  Lock,
  Package,
  Watch,
} from 'lucide-react';
import type { ItemCategory, UnifiedItem } from '../types/campus';

interface ItemCardProps {
  item: UnifiedItem;
  onSelect: (item: UnifiedItem) => void;
}

function getCategoryIcon(category: ItemCategory) {
  switch (category) {
    case 'Electronics':
      return Laptop;
    case 'ID & Cards':
      return CreditCard;
    case 'Keys':
      return Key;
    case 'Bags & Apparel':
      return Briefcase;
    case 'Books & Notes':
      return BookOpen;
    case 'Accessories':
      return Watch;
    default:
      return Package;
  }
}

export function getItemStatusDisplay(item: UnifiedItem): {
  label: string;
  toneClass: string;
  isResolved: boolean;
} {
  if (item.reportType === 'found') {
    switch (item.availabilityStatus) {
      case 'returned':
        return { label: 'Returned to Owner', toneClass: 'text-emerald-700', isResolved: true };
      case 'claim_pending':
        return { label: 'Claim Under Review', toneClass: 'text-amber-700', isResolved: false };
      default:
        return { label: 'Available for Claim', toneClass: 'text-blue-700', isResolved: false };
    }
  }
  switch (item.status) {
    case 'found_by_owner':
    case 'closed':
      return { label: 'Closed / Recovered', toneClass: 'text-emerald-700', isResolved: true };
    case 'matched':
      return { label: 'Match Identified', toneClass: 'text-amber-700', isResolved: false };
    default:
      return { label: 'Actively Seeking', toneClass: 'text-red-700', isResolved: false };
  }
}

export function ItemCard({ item, onSelect }: ItemCardProps) {
  const [imgError, setImgError] = useState(false);
  const Icon = getCategoryIcon(item.category);
  const dateStr = item.reportType === 'lost' ? item.lostDate : item.foundDate;
  const statusInfo = getItemStatusDisplay(item);

  return (
    <article className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-blue-400 transition-colors">
      <button
        type="button"
        onClick={() => onSelect(item)}
        className="text-left flex-1 flex flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        <div className="relative aspect-[4/3] w-full bg-slate-100 border-b border-slate-200 overflow-hidden">
          {item.imageUrl && !imgError ? (
            <img
              src={item.imageUrl}
              alt={item.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-100 via-blue-50/60 to-slate-200 flex flex-col items-center justify-center p-4 text-center">
              <Icon className="w-9 h-9 text-[#0B1F3A]/50 mb-2" aria-hidden="true" />
              <span className="text-xs font-medium text-slate-500">{item.category}</span>
            </div>
          )}
        </div>

        <div className="p-5 flex-1 flex flex-col justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500 mb-1.5">
              <span>{item.reportType === 'lost' ? 'Lost Report' : 'Found Report'}</span>
              <span aria-hidden="true"> · </span>
              <span>{item.category}</span>
            </p>

            <h3 className="text-base font-bold text-[#0B1F3A] line-clamp-1">{item.title}</h3>

            <p className="text-sm text-slate-600 mt-1.5 line-clamp-2 leading-relaxed">
              {item.description}
            </p>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2 text-slate-600">
              <span className="truncate">{item.location}</span>
              <span className="font-mono tabular-nums shrink-0 text-slate-500">{dateStr}</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className={`inline-flex items-center gap-1.5 font-semibold ${statusInfo.toneClass}`}>
                {statusInfo.isResolved ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{statusInfo.label}</span>
              </span>

              {item.isValuable && (
                <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                  <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Protected</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </button>
    </article>
  );
}
