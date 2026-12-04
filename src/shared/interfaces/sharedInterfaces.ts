export interface TableOptions {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
}

export interface AlertDialogProps {
    DeleteEntity: () => void | Promise<void>
    handleOpen: () => void
    title: string
    dialogMessage: string
}

export interface SelectOptions {
    value: number,
    description: string,
}
