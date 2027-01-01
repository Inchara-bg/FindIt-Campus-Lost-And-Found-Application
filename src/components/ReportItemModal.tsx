import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Lock,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatFirestoreErrorMessage } from '../firebase';
import {
  createFoundItem,
  createLostItem,
  getVerificationSecret,
  updateFoundItem,
  updateLostItem,
} from '../services/firestoreService';
import {
  BLUEPRINT_LIMITS,
  CAMPUS_LOCATIONS,
  ITEM_CATEGORIES,
  type ItemCategory,
  type UnifiedItem,
} from '../types/campus';

interface ReportItemModalProps {
  isOpen: boolean;
  initialType?: 'lost' | 'found';
  editingItem?: UnifiedItem | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ReportItemModal({
  isOpen,
  initialType = 'lost',
  editingItem = null,
  onClose,
  onSaved,
}: ReportItemModalProps) {
  const { user, profile } = useAuth();
  const todayStr = new Date().toISOString().slice(0, 10);

  const [reportType, setReportType] = useState<'lost' | 'found'>(initialType);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ItemCategory>('Electronics');
  const [location, setLocation] = useState<string>(CAMPUS_LOCATIONS[0]);
  const [customLocation, setCustomLocation] = useState('');
  const [dateValue, setDateValue] = useState(todayStr);
  const [dropoffLocation, setDropoffLocation] = useState('Holding safely with me');
  const [description, setDescription] = useState('');
  const [isValuable, setIsValuable] = useState(false);
  const [sensitiveDetails, setSensitiveDetails] = useState('');

  const [existingImageUrl, setExistingImageUrl] = useState('');
  const [existingImagePath, setExistingImagePath] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);

    if (editingItem) {
      setReportType(editingItem.reportType);
      setTitle(editingItem.title);
      setCategory(editingItem.category);
      const isPresetLoc = (CAMPUS_LOCATIONS as readonly string[]).includes(editingItem.location);
      if (isPresetLoc) {
        setLocation(editingItem.location);
        setCustomLocation('');
      } else {
        setLocation('Other Campus Location');
        setCustomLocation(editingItem.location);
      }
      setDateValue(
        editingItem.reportType === 'lost' ? editingItem.lostDate : editingItem.foundDate
      );
      setDropoffLocation(
        editingItem.reportType === 'found' ? editingItem.dropoffLocation || '' : ''
      );
      setDescription(editingItem.description);
      setIsValuable(editingItem.isValuable);
      setExistingImageUrl(editingItem.imageUrl || '');
      setExistingImagePath(editingItem.imagePath || '');

      if (editingItem.isValuable) {
        void getVerificationSecret(editingItem.reportType, editingItem.id)
          .then((sec) => setSensitiveDetails(sec?.sensitiveDetails || ''))
          .catch(() => setSensitiveDetails(''));
      } else {
        setSensitiveDetails('');
      }
    } else {
      setReportType(initialType);
      setTitle('');
      setCategory('Electronics');
      setLocation(CAMPUS_LOCATIONS[0]);
      setCustomLocation('');
      setDateValue(todayStr);
      setDropoffLocation('Holding safely with me');
      setDescription('');
      setIsValuable(false);
      setSensitiveDetails('');
      setExistingImageUrl('');
      setExistingImagePath('');
    }
  }, [isOpen, editingItem, initialType, todayStr]);

  if (!isOpen) return null;

  const handleRemoveImage = () => {
    setExistingImageUrl('');
    setExistingImagePath('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);

    const resolvedLocation =
      location === 'Other Campus Location' ? customLocation.trim() : location;

    if (title.trim().length < BLUEPRINT_LIMITS.TITLE_MIN) {
      setErrorMsg(`Item name must be at least ${BLUEPRINT_LIMITS.TITLE_MIN} characters.`);
      return;
    }
    if (resolvedLocation.length < BLUEPRINT_LIMITS.LOCATION_MIN) {
      setErrorMsg('Please specify the campus location.');
      return;
    }
    if (description.trim().length < BLUEPRINT_LIMITS.DESCRIPTION_MIN) {
      setErrorMsg(
        `Description must be at least ${BLUEPRINT_LIMITS.DESCRIPTION_MIN} characters to help verify the item.`
      );
      return;
    }
    if (!dateValue) {
      setErrorMsg('Please choose a valid date.');
      return;
    }
    if (isValuable && sensitiveDetails.trim().length === 0) {
      setErrorMsg(
        'Please provide private verification details for this valuable item (hidden from public view).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const imageUrl = existingImageUrl;
      const imagePath = existingImagePath;

      const reporterName =
        profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Student';

      if (editingItem) {
        if (editingItem.reportType === 'lost') {
          await updateLostItem(editingItem.id, user.uid, {
            title,
            category,
            description,
            location: resolvedLocation,
            lostDate: dateValue,
            imageUrl,
            imagePath,
            isValuable,
            status: editingItem.status,
            sensitiveDetails,
          });
        } else {
          await updateFoundItem(editingItem.id, user.uid, {
            title,
            category,
            description,
            location: resolvedLocation,
            foundDate: dateValue,
            dropoffLocation,
            imageUrl,
            imagePath,
            isValuable,
            availabilityStatus: editingItem.availabilityStatus,
            sensitiveDetails,
          });
        }
      } else if (reportType === 'lost') {
        await createLostItem({
          title,
          category,
          description,
          location: resolvedLocation,
          lostDate: dateValue,
          imageUrl,
          imagePath,
          isValuable,
          sensitiveDetails,
          reporterId: user.uid,
          reporterName,
        });
      } else {
        await createFoundItem({
          title,
          category,
          description,
          location: resolvedLocation,
          foundDate: dateValue,
          dropoffLocation,
          imageUrl,
          imagePath,
          isValuable,
          sensitiveDetails,
          reporterId: user.uid,
          reporterName,
        });
      }

      onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(formatFirestoreErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
          <h2 id="report-modal-title" className="text-lg font-bold text-[#0B1F3A]">
            {editingItem
              ? `Edit ${editingItem.reportType === 'lost' ? 'Lost' : 'Found'} Item Report`
              : 'Submit Lost or Found Report'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {!editingItem && (
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setReportType('lost')}
                className={`py-2 text-sm font-semibold rounded-md transition-colors ${
                  reportType === 'lost'
                    ? 'bg-[#0B1F3A] text-white'
                    : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                I Lost Something
              </button>
              <button
                type="button"
                onClick={() => setReportType('found')}
                className={`py-2 text-sm font-semibold rounded-md transition-colors ${
                  reportType === 'found'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                I Found Something
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="item-title"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Item Name
              </label>
              <input
                id="item-title"
                type="text"
                required
                minLength={BLUEPRINT_LIMITS.TITLE_MIN}
                maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Silver Sony WH-1000XM5 Headphones in Navy Case"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="item-category"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Category
              </label>
              <select
                id="item-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="item-date"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {reportType === 'lost' ? 'Date Last Seen' : 'Date Found'}
              </label>
              <input
                id="item-date"
                type="date"
                required
                max={todayStr}
                value={dateValue}
                onChange={(e) => setDateValue(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono tabular-nums"
              />
            </div>

            <div className={location === 'Other Campus Location' ? '' : 'sm:col-span-2'}>
              <label
                htmlFor="item-location"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {reportType === 'lost' ? 'Last-Seen Location' : 'Found Location'}
              </label>
              <select
                id="item-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {CAMPUS_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            {location === 'Other Campus Location' && (
              <div>
                <label
                  htmlFor="item-custom-location"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Specify Building / Area
                </label>
                <input
                  id="item-custom-location"
                  type="text"
                  required
                  minLength={2}
                  maxLength={BLUEPRINT_LIMITS.LOCATION_MAX}
                  value={customLocation}
                  onChange={(e) => setCustomLocation(e.target.value)}
                  placeholder="e.g., West Chemistry Annex Room 204"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            {reportType === 'found' && (
              <div className="sm:col-span-2">
                <label
                  htmlFor="item-dropoff"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Current Custody / Drop-Off Location
                </label>
                <input
                  id="item-dropoff"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.LOCATION_MAX}
                  value={dropoffLocation}
                  onChange={(e) => setDropoffLocation(e.target.value)}
                  placeholder="e.g., Deposited at Student Union Desk or Holding safely with me"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="item-description"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Public Description
            </label>
            <textarea
              id="item-description"
              rows={3}
              required
              minLength={BLUEPRINT_LIMITS.DESCRIPTION_MIN}
              maxLength={BLUEPRINT_LIMITS.DESCRIPTION_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe general appearance, color, brand, and context. Keep unique serial numbers or wallet contents in the private field below if valuable."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Valuable Item Protection */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isValuable}
                onChange={(e) => setIsValuable(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <div>
                <span className="text-sm font-semibold text-[#0B1F3A] inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                  High-Value or Sensitive Item Protection
                </span>
                <p className="text-xs text-slate-600 mt-0.5">
                  Store hidden identifying details (serial number, lockscreen image, engraved initials, exact card count) privately so only you and campus admins see them when verifying claims.
                </p>
              </div>
            </label>

            {isValuable && (
              <div>
                <label
                  htmlFor="item-sensitive"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Private Verification Details (Hidden from Public)
                </label>
                <textarea
                  id="item-sensitive"
                  rows={2}
                  required={isValuable}
                  maxLength={BLUEPRINT_LIMITS.SENSITIVE_DETAILS_MAX}
                  value={sensitiveDetails}
                  onChange={(e) => setSensitiveDetails(e.target.value)}
                  placeholder="e.g., Last 4 digits of serial number, sticker inside lid, specific key fob tag..."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>

          {/* Existing Photograph (when editing) / Upload Bypass Notice */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">
              Item Photograph
            </span>

            {existingImageUrl ? (
              <div className="relative rounded-xl border border-slate-200 overflow-hidden bg-slate-100">
                <img
                  src={existingImageUrl}
                  alt="Existing item photograph"
                  referrerPolicy="no-referrer"
                  className="w-full h-48 object-cover"
                />
                <button
                  type="button"
                  onClick={handleRemoveImage}
                  className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900/80 hover:bg-slate-900 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Remove Photo
                </button>
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600">
                Photo uploads are disabled for now so you can submit and manage reports without external image storage setup. Include clear identifying details in the description above.
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
            >
              {submitting
                ? 'Saving...'
                : editingItem
                  ? 'Save Changes'
                  : reportType === 'lost'
                    ? 'Publish Lost Report'
                    : 'Publish Found Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
