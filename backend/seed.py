import datetime
import random
from typing import List

from sqlalchemy.orm import Session

from database import Base, SessionLocal, engine
import models
from routers.auth import hash_password

SEED_CATEGORY_NAMES = (
    "Aplicaciones Web",
    "Móvil e iOS",
    "Inteligencia Artificial",
    "Gestión Empresarial",
)

SEED_USERS = (
    {"nombre": "Admin Master", "correo": "admin@nexus.com", "rol": models.RolUsuario.ADMIN.value},
    {"nombre": "Carlos Software (Vendedor)", "correo": "carlos@nexus.com", "rol": models.RolUsuario.VENDEDOR.value},
    {"nombre": "Tech Corp (Vendedor)", "correo": "techcorp@nexus.com", "rol": models.RolUsuario.VENDEDOR.value},
    {"nombre": "Juan Comprador", "correo": "juan@nexus.com", "rol": models.RolUsuario.COMPRADOR.value},
    {"nombre": "Maria Compradora", "correo": "maria@nexus.com", "rol": models.RolUsuario.COMPRADOR.value},
)

SEED_APPLICATIONS = (
    {"titulo": "Sistema de Inventario Pro", "desc": "Gestión completa de inventarios.", "tech": "React, Node.js", "precio": 49.99, "img": "/uploads/images/ui_inventario.png"},
    {"titulo": "App de Delivery Express", "desc": "App móvil para repartidores.", "tech": "Flutter, Firebase", "precio": 99.99, "img": "/uploads/images/ui_delivery.png"},
    {"titulo": "Chatbot de IA para Ventas", "desc": "Bot conversacional para aumentar ventas.", "tech": "Python, FastAPI", "precio": 149.00, "img": "/uploads/images/ui_chatbot.png"},
    {"titulo": "CRM Empresarial Universitario", "desc": "CRM adaptado a universidades.", "tech": "Vue, Django", "precio": 199.99, "img": "/uploads/images/ui_crm.png"},
    {"titulo": "Punto de Venta Web", "desc": "POS completo para supermercados.", "tech": "React, PHP", "precio": 29.99, "img": "/uploads/images/ui_pos.png"},
    {"titulo": "Generador de Facturas IA", "desc": "Automatiza facturas usando OCR.", "tech": "Python, OpenCV", "precio": 89.00, "img": "/uploads/images/ui_facturas.png"},
    {"titulo": "E-commerce Template", "desc": "Plantilla de ecommerce fullstack.", "tech": "Next.js, Stripe", "precio": 59.99, "img": "/uploads/images/ui_ecommerce.png"},
    {"titulo": "Fitness App MVP", "desc": "Aplicación base para gimnasios.", "tech": "React Native", "precio": 39.99, "img": "/uploads/images/ui_fitness.png"},
)

SEED_TRANSACTION_ATTEMPTS = 15


def _seed_categories(db: Session) -> List[models.Categoria]:
    print("Creando Categorías...")
    categorias_db: List[models.Categoria] = []
    for nombre in SEED_CATEGORY_NAMES:
        categoria = (
            db.query(models.Categoria)
            .filter(models.Categoria.nombre == nombre)
            .first()
        )
        if not categoria:
            categoria = models.Categoria(
                nombre=nombre,
                descripcion=f"Apps enfocadas en {nombre}",
                icono="FaLaptopCode",
            )
            db.add(categoria)
            db.commit()
            db.refresh(categoria)
        categorias_db.append(categoria)
    return categorias_db


def _seed_users(db: Session) -> List[models.Usuario]:
    print("Creando Usuarios...")
    usuarios_creados: List[models.Usuario] = []
    for user_data in SEED_USERS:
        db_user = (
            db.query(models.Usuario)
            .filter(models.Usuario.correo == user_data["correo"])
            .first()
        )
        if not db_user:
            plan = (
                models.PlanSuscripcion.PREMIUM.value
                if user_data["rol"] == models.RolUsuario.VENDEDOR.value
                else models.PlanSuscripcion.BASICO.value
            )
            db_user = models.Usuario(
                nombre=user_data["nombre"],
                correo=user_data["correo"],
                password_hash=hash_password("123456"),
                rol=user_data["rol"],
                plan_suscripcion=plan,
            )
            db.add(db_user)
            db.commit()
            db.refresh(db_user)
        usuarios_creados.append(db_user)
    return usuarios_creados


def _seed_applications(
    db: Session,
    vendedores: List[models.Usuario],
    categorias: List[models.Categoria],
) -> List[models.Aplicacion]:
    print("Creando Aplicaciones...")
    apps_creadas: List[models.Aplicacion] = []
    for app_data in SEED_APPLICATIONS:
        app_db = (
            db.query(models.Aplicacion)
            .filter(models.Aplicacion.titulo == app_data["titulo"])
            .first()
        )
        if not app_db:
            app_db = models.Aplicacion(
                titulo=app_data["titulo"],
                descripcion=f"{app_data['desc']} Lorem ipsum dolor sit amet consectetur adipiscing elit.",
                tecnologia=app_data["tech"],
                precio_sugerido=app_data["precio"] + 10,
                precio_venta=app_data["precio"],
                imagenes_urls=app_data["img"],
                vendedor_id=random.choice(vendedores).id,
                categoria_id=random.choice(categorias).id,
                sello_calidad=random.choice([True, False]),
                visitas=random.randint(10, 500),
            )
            db.add(app_db)
            db.commit()
            db.refresh(app_db)
        else:
            app_db.imagenes_urls = app_data["img"]
            db.commit()
            db.refresh(app_db)

        has_gallery = (
            db.query(models.AplicacionImagen)
            .filter(models.AplicacionImagen.aplicacion_id == app_db.id)
            .first()
        )
        if not has_gallery and app_data["img"]:
            db.add(
                models.AplicacionImagen(
                    aplicacion_id=app_db.id,
                    url=app_data["img"],
                    orden=0,
                    es_principal=True,
                )
            )
            db.commit()

        apps_creadas.append(app_db)
    return apps_creadas


def _seed_transactions_and_reviews(
    db: Session,
    apps_creadas: List[models.Aplicacion],
    compradores: List[models.Usuario],
) -> None:
    print("Creando Transacciones y Reseñas...")
    for _ in range(SEED_TRANSACTION_ATTEMPTS):
        app = random.choice(apps_creadas)
        comprador = random.choice(compradores)
        existing_transaction = (
            db.query(models.Transaccion)
            .filter_by(aplicacion_id=app.id, comprador_id=comprador.id)
            .first()
        )
        if existing_transaction:
            continue

        transaction = models.Transaccion(
            monto_pagado=app.precio_venta,
            estado_pago=models.EstadoPago.COMPLETADO.value,
            aplicacion_id=app.id,
            comprador_id=comprador.id,
            fecha=models.utc_now() - datetime.timedelta(days=random.randint(1, 30)),
        )
        db.add(transaction)
        db.flush()

        if random.random() > 0.2:
            comentario = (
                "¡Excelente aplicación! Funciona perfecto."
                if random.random() > 0.5
                else "Muy buena, me ahorró mucho tiempo."
            )
            resena = models.Resena(
                estrellas=random.randint(3, 5),
                comentario=comentario,
                aplicacion_id=app.id,
                usuario_id=comprador.id,
            )
            db.add(resena)

    db.commit()


def seed_database() -> None:
    print("Iniciando Seed de la Base de Datos...")
    Base.metadata.create_all(bind=engine)

    db: Session = SessionLocal()
    try:
        print("Limpiando DB (omitido en seed simple para no borrar admins reales)...")
        categorias = _seed_categories(db)
        usuarios = _seed_users(db)
        vendedores = [u for u in usuarios if u.rol == models.RolUsuario.VENDEDOR.value]
        compradores = [u for u in usuarios if u.rol == models.RolUsuario.COMPRADOR.value]
        apps_creadas = _seed_applications(db, vendedores, categorias)
        _seed_transactions_and_reviews(db, apps_creadas, compradores)
        print("Base de datos poblada exitosamente!")
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
