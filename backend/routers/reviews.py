from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
import models
import schemas
from services.security_service import require_buyer

router = APIRouter(prefix="/api/reviews", tags=["Reseñas"])


def _has_completed_purchase(db: Session, app_id: int, usuario_id: int) -> bool:
    return (
        db.query(models.Transaccion)
        .filter(
            models.Transaccion.aplicacion_id == app_id,
            models.Transaccion.comprador_id == usuario_id,
            models.Transaccion.estado_pago == models.EstadoPago.COMPLETADO.value,
        )
        .first()
        is not None
    )


def _has_existing_review(db: Session, app_id: int, usuario_id: int) -> bool:
    return (
        db.query(models.Resena)
        .filter(
            models.Resena.aplicacion_id == app_id,
            models.Resena.usuario_id == usuario_id,
        )
        .first()
        is not None
    )


@router.post("/", response_model=schemas.ResenaResponse, status_code=201)
def create_review(
    app_id: int,
    review: schemas.ResenaCreate,
    usuario_id: Optional[int] = None,
    current_user: models.Usuario = Depends(require_buyer),
    db: Session = Depends(get_db),
):
    resolved_user_id = current_user.id

    if not _has_completed_purchase(db, app_id, resolved_user_id):
        raise HTTPException(
            status_code=403,
            detail="Debes comprar la aplicación para dejar una reseña.",
        )

    if _has_existing_review(db, app_id, resolved_user_id):
        raise HTTPException(
            status_code=400,
            detail="Ya dejaste una reseña para esta aplicación.",
        )

    nueva_resena = models.Resena(
        estrellas=review.estrellas,
        comentario=review.comentario,
        aplicacion_id=app_id,
        usuario_id=resolved_user_id,
    )
    db.add(nueva_resena)
    db.commit()
    db.refresh(nueva_resena)
    return nueva_resena


@router.get("/{app_id}", response_model=List[schemas.ResenaResponse])
def get_reviews(app_id: int, db: Session = Depends(get_db)):
    resenas = (
        db.query(models.Resena)
        .filter(models.Resena.aplicacion_id == app_id)
        .order_by(models.Resena.fecha.desc())
        .all()
    )
    verified_buyer_ids = {
        row[0]
        for row in db.query(models.Transaccion.comprador_id)
        .filter(
            models.Transaccion.aplicacion_id == app_id,
            models.Transaccion.estado_pago == models.EstadoPago.COMPLETADO.value,
        )
        .all()
    }
    return [
        schemas.ResenaResponse(
            id=resena.id,
            estrellas=resena.estrellas,
            comentario=resena.comentario,
            fecha=resena.fecha,
            usuario_id=resena.usuario_id,
            autor_nombre=resena.usuario.nombre if resena.usuario else "Usuario",
            compra_verificada=resena.usuario_id in verified_buyer_ids,
        )
        for resena in resenas
    ]
