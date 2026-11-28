"""Financial profile and the educational credit-readiness estimate."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, get_language
from app.core.rate_limit import rate_limit
from app.models import User
from app.schemas.assessment import EligibilityIn, EligibilityOut, FinanceProfileOut
from app.services import assessment_engine, learning_service
from app.services.financial_intelligence import ReadinessInput, estimate_readiness

router = APIRouter(prefix="/api/finance", tags=["finance"])


@router.get("/profile", response_model=FinanceProfileOut)
def profile(user: User = Depends(get_current_user), lang: str = Depends(get_language),
            db: Session = Depends(get_db)):
    """The profile from the latest completed assessment, if there is one."""
    latest = assessment_engine.latest_completed(db, user)
    if latest is None:
        return FinanceProfileOut(has_assessment=False, results=None)
    return FinanceProfileOut(
        has_assessment=True, results=assessment_engine.get_results(db, user, latest, lang)
    )


# `/insights` is the same data under the name used in the API plan.
router.add_api_route("/insights", profile, methods=["GET"], response_model=FinanceProfileOut)


@router.post(
    "/eligibility-estimate",
    response_model=EligibilityOut,
    dependencies=[Depends(rate_limit("estimate", 30, 60))],
)
def eligibility_estimate(data: EligibilityIn, user: User = Depends(get_current_user),
                         lang: str = Depends(get_language), db: Session = Depends(get_db)):
    """An educational readiness estimate. The submitted figures are NOT stored."""
    result = estimate_readiness(ReadinessInput(**data.model_dump()))
    return EligibilityOut(
        band=result.band,
        debt_to_income_percent=result.debt_to_income_percent,
        factors=result.factors,
        recommended_modules=learning_service.summaries_for_slugs(
            db, user, lang, result.module_slugs
        ),
    )
