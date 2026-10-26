import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Pagination, PaginationContent, PaginationItem } from "@/components/ui/pagination";

export function SellerPagination({ page, lastPage, onPageChange }: { page: number; lastPage: number; onPageChange: (page: number) => void }) {
  const first = Math.max(1, Math.min(page - 1, lastPage - 2));
  const pages = Array.from({ length: Math.min(3, lastPage) }, (_, index) => first + index);
  return <Pagination aria-label="Páginas de vendedores" className="mx-0 w-auto"><PaginationContent>
    <PaginationItem><Button variant="ghost" size="xs" disabled={page === 1} onClick={() => onPageChange(page - 1)}><ChevronLeft data-icon="inline-start" />Anterior</Button></PaginationItem>
    {pages.map((number) => <PaginationItem key={number}><Button variant={number === page ? "default" : "ghost"} size="icon-xs" aria-label={`Página ${number}`} aria-current={number === page ? "page" : undefined} onClick={() => onPageChange(number)}>{number}</Button></PaginationItem>)}
    <PaginationItem><Button variant="outline" size="xs" disabled={page === lastPage} onClick={() => onPageChange(page + 1)}>Próxima<ChevronRight data-icon="inline-end" /></Button></PaginationItem>
  </PaginationContent></Pagination>;
}
