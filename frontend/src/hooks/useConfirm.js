import { useContext } from 'react'
import { ConfirmContext } from '../context/confirmContext'

// const confirm = useConfirm(); if (!(await confirm({ title, message, confirmLabel, tone }))) return
export function useConfirm() {
  return useContext(ConfirmContext)
}
