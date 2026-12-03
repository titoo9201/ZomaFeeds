import { FOOD_CATEGORIES } from './categories'
import '../../styles/partner.css'

// Single-select category chips (Stitch r_05 "Category (9)").
const CategoryChips = ({ value, onChange, idPrefix = 'category' }) => <div className="pt-field">
  <span className="pt-field__label" id={`${idPrefix}-label`}>Category ({FOOD_CATEGORIES.length})</span>
  <div className="pt-chips" role="radiogroup" aria-labelledby={`${idPrefix}-label`}>
    {FOOD_CATEGORIES.map(category => <button key={category.value} type="button" role="radio" aria-checked={value === category.value} className={`pt-chip ${value === category.value ? 'is-selected' : ''}`} onClick={() => onChange(category.value)} title={category.value}>{category.label}</button>)}
  </div>
</div>

export default CategoryChips
