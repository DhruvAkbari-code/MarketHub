from uuid import UUID
from datetime import datetime, timezone

from beanie import PydanticObjectId
from fastapi import (
    APIRouter,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    Depends,
    status,
)
from sqlmodel import select as sql_select
from sqlmodel.ext.asyncio.session import AsyncSession

from core_services.dependencies import (
    get_db_session,
    require_approved_vendor,
    require_roles,
)
from core_services.models.category import Category
from core_services.models.product import Product, ProductImage, ProductVariant
from core_services.models.user import User, Role
from core_services.schemas.product_schema import (
    ImageReorder,
    ImageUpdate,
    ProductCreate,
    ProductImageResponse,
    ProductResponse,
    ProductUpdate,
    ProductVariantCreate,
    ProductVariantUpdate,
)
from core_services.services.product_service import delete_image, upload_image

router = APIRouter(prefix="/products", tags=["products"])


async def get_owned_product(id: PydanticObjectId, vendor: User) -> Product:
    product = await Product.get(id)
    if not product:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "The product not found.")
    if product.vendor_id != vendor.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You do not own this product.")
    return product


# ============================================================
# GET ROUTES — order matters!
# Fixed-path routes (/search, /me, /vendor/…) MUST come before
# the catch-all /{id}, otherwise FastAPI will try to parse
# "search" / "me" / "vendor" as a PydanticObjectId and 422.
# ============================================================


@router.get("", response_model=list[ProductResponse])
async def list_products(
    skip: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100)
):
    return (
        await Product.find(Product.is_active == True).skip(skip).limit(limit).to_list()
    )


@router.get("/search", response_model=list[ProductResponse])
async def search_products(
    q: str = Query(min_length=1),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
):
    return (
        await Product.find({"$text": {"$search": q}, "is_active": True})
        .skip(skip)
        .limit(limit)
        .to_list()
    )


@router.get("/me", response_model=list[ProductResponse])
async def my_products(
    vendor: User = Depends(require_roles(Role.vendor)),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
):
    return (
        await Product.find(Product.vendor_id == vendor.id)
        .skip(skip)
        .limit(limit)
        .to_list()
    )


@router.get("/vendor/{vendor_id}", response_model=list[ProductResponse])
async def products_by_vendor(
    vendor_id: UUID,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
):
    return (
        await Product.find(
            Product.vendor_id == vendor_id,
            Product.is_active == True,
        )
        .skip(skip)
        .limit(limit)
        .to_list()
    )


# ⚠️ must be the LAST GET — it's the catch-all
@router.get("/{id}", response_model=ProductResponse)
async def get_product(id: PydanticObjectId):
    product = await Product.get(id)
    if not product or not product.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "The product not found.")
    return product


# ============================================================
# WRITES — approved vendors only
# ============================================================


@router.post("", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
async def create_product(
    payload: ProductCreate,
    vendor: User = Depends(require_approved_vendor),
):
    category = await Category.get(payload.category_id)
    if not category or not category.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "the category not found.")

    product = Product(
        vendor_id=vendor.id,
        category_id=payload.category_id,
        name=payload.name.strip(),
        description=payload.description,
        variants=[ProductVariant(**v.model_dump()) for v in payload.variants],
    )
    await product.insert()
    return product


@router.patch("/{id}", response_model=ProductResponse)
async def update_product(
    id: PydanticObjectId,
    payload: ProductUpdate,
    vendor: User = Depends(require_approved_vendor),
):
    product = await get_owned_product(id, vendor)
    data = payload.model_dump(exclude_unset=True)

    if "category_id" in data:
        category = await Category.get(data["category_id"])
        if not category or not category.is_active:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "The category not found.")
    if "name" in data:
        data["name"] = data["name"].strip()

    data["updated_at"] = datetime.now(timezone.utc)
    await product.set(data)
    return product


@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_product(
    id: PydanticObjectId,
    vendor: User = Depends(require_approved_vendor),
):
    product = await get_owned_product(id, vendor)
    await product.set({"is_active": False, "updated_at": datetime.now(timezone.utc)})


# ============================================================
# IMAGES — approved vendors only
# ============================================================


@router.post(
    "/{id}/images",
    response_model=list[ProductImageResponse],
    status_code=status.HTTP_201_CREATED,
)
async def add_image(
    id: PydanticObjectId,
    file: UploadFile = File(...),
    alt: str | None = Form(default=None, max_length=200),
    vendor: User = Depends(require_approved_vendor),
):
    product = await get_owned_product(id, vendor)
    if len(product.images) >= 10:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "A product can have at most 10 images."
        )

    uploaded = await upload_image(file)
    product.images.append(ProductImage(**uploaded, alt=alt, order=len(product.images)))
    product.updated_at = datetime.now(timezone.utc)
    await product.save()
    return product.images


@router.patch("/{id}/images/reorder", response_model=list[ProductImageResponse])
async def reorder_images(
    id: PydanticObjectId,
    payload: ImageReorder,
    vendor: User = Depends(require_approved_vendor),
):
    product = await get_owned_product(id, vendor)
    current = {img.id: img for img in product.images}
    if set(payload.image_ids) != set(current) or len(payload.image_ids) != len(current):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Send every image id of this product exactly once.",
        )

    product.images = [current[i] for i in payload.image_ids]
    for position, img in enumerate(product.images):
        img.order = position
    product.updated_at = datetime.now(timezone.utc)
    await product.save()
    return product.images


@router.patch("/{id}/images/{image_id}", response_model=ProductImageResponse)
async def update_image(
    id: PydanticObjectId,
    image_id: UUID,
    payload: ImageUpdate,
    vendor: User = Depends(require_approved_vendor),
):
    product = await get_owned_product(id, vendor)
    image = next((i for i in product.images if i.id == image_id), None)
    if not image:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "The image not found.")

    image.alt = payload.alt
    product.updated_at = datetime.now(timezone.utc)
    await product.save()
    return image


@router.delete("/{id}/images/{image_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_product_image(
    id: PydanticObjectId,
    image_id: UUID,
    vendor: User = Depends(require_approved_vendor),
):
    product = await get_owned_product(id, vendor)
    image = next((i for i in product.images if i.id == image_id), None)
    if not image:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "The image not found.")

    product.images = [i for i in product.images if i.id != image_id]
    for position, img in enumerate(product.images):
        img.order = position
    product.updated_at = datetime.now(timezone.utc)
    await product.save()
    await delete_image(image.public_id)


# ============================================================
# VARIANTS — approved vendors only
# ============================================================


@router.post(
    "/{id}/variants",
    response_model=ProductResponse,
    status_code=status.HTTP_201_CREATED,
)
async def add_variant(
    id: PydanticObjectId,
    payload: ProductVariantCreate,
    vendor: User = Depends(require_approved_vendor),
):
    product = await get_owned_product(id, vendor)
    product.variants.append(ProductVariant(**payload.model_dump()))
    product.updated_at = datetime.now(timezone.utc)
    await product.save()
    return product


@router.patch("/{id}/variants/{variant_id}", response_model=ProductResponse)
async def update_variant(
    id: PydanticObjectId,
    variant_id: UUID,
    payload: ProductVariantUpdate,
    vendor: User = Depends(require_approved_vendor),
):
    product = await get_owned_product(id, vendor)
    variant = next((v for v in product.variants if v.id == variant_id), None)
    if not variant:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "The variant not found.")

    data = payload.model_dump(exclude_unset=True)
    if data:
        for key, value in data.items():
            setattr(variant, key, value)
        product.updated_at = datetime.now(timezone.utc)
        await product.save()
    return product


@router.delete(
    "/{id}/variants/{variant_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_variant(
    id: PydanticObjectId,
    variant_id: UUID,
    vendor: User = Depends(require_approved_vendor),
    db: AsyncSession = Depends(get_db_session),
):
    product = await get_owned_product(id, vendor)
    variant = next((v for v in product.variants if v.id == variant_id), None)
    if not variant:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "The variant not found.")

    if len(product.variants) == 1:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "A product must have at least one variant.",
        )

    from core_services.models.inventory import Inventory

    row = (
        await db.exec(
            sql_select(Inventory).where(
                Inventory.product_id == str(id),
                Inventory.variant_id == variant_id,
            )
        )
    ).first()
    if row and (row.available_qty > 0 or row.sold_qty > 0):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Cannot delete a variant that has stock or sales. Hide it instead.",
        )

    product.variants = [v for v in product.variants if v.id != variant_id]
    product.updated_at = datetime.now(timezone.utc)
    await product.save()
