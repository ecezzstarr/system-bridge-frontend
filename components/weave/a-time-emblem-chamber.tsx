import styles from './a-time-operations.module.css'

/** Uses the official first-party Blue/Red emblem, not a rendered mockup. */
export function ATimeEmblemChamber(){
  return <span aria-hidden="true" className={styles.chamber}><img src="/icon.svg" width={64} height={64} alt=""/></span>
}
